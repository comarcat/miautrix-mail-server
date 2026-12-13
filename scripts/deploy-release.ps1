[CmdletBinding()]
param(
    [string]$TargetIp = '10.11.1.51',
    [string]$TargetUser = 'root',
    [string]$SshKey,
    [switch]$SkipTests,
    [switch]$RunMigrations,
    [switch]$DryRun,
    [switch]$ForceRebuild,
    [switch]$Rollback,
    [switch]$RestoreDatabase,
    [switch]$Status,
    [switch]$SkipCleanup,
    [switch]$AllowDirty,
    [switch]$LocalTest,
    [switch]$ConfigureNginx
)
$ErrorActionPreference = 'Stop'
$Repo = Split-Path -Parent $PSScriptRoot
$BundledDotnet = Join-Path $env:TEMP 'miautrix-dotnet-sdk/dotnet.exe'
if (Test-Path -LiteralPath $BundledDotnet) {
    $pathDotnetVersion = (& dotnet --version 2>$null | Out-String).Trim()
    if ($LASTEXITCODE -ne 0 -or $pathDotnetVersion -notmatch '^10\.') {
        $env:PATH = (Split-Path -Parent $BundledDotnet) + [IO.Path]::PathSeparator + $env:PATH
    }
}
function Invoke-Checked([string]$Label, [scriptblock]$Action) {
    Write-Host "== $Label =="
    & $Action
    if ($LASTEXITCODE -ne 0) { throw "$Label failed with exit code $LASTEXITCODE" }
}
function Get-ReleaseVersion {
    $version = Select-String -Path (Join-Path $Repo 'CHANGELOG.md') -Pattern '^## \[([^\]]+)\]' |
        Where-Object { $_.Matches[0].Groups[1].Value -notmatch '^Unreleased' } | Select-Object -First 1
    if (-not $version) { throw 'Could not read top CHANGELOG version.' }
    return $version.Matches[0].Groups[1].Value
}
function Get-ReleaseId {
    $version = Get-ReleaseVersion
    $sha = (& git -C $Repo rev-parse --short HEAD).Trim()
    if ($LASTEXITCODE -ne 0 -or -not $sha) { throw 'HEAD is unavailable.' }
    return "v$version-$sha-$([DateTime]::UtcNow.ToString('yyyyMMddHHmm'))"
}
function Get-ReleaseTreeHash {
    $status = (& git -C $Repo status --porcelain --untracked-files=no -- . ':(exclude)graphify-out') -join "`n"
    if ($LASTEXITCODE -ne 0) { throw 'git status failed while hashing the release tree.' }
    $diff = (& git -C $Repo diff --binary HEAD -- . ':(exclude)graphify-out' | Out-String)
    if ($LASTEXITCODE -ne 0) { throw 'git diff failed while hashing the release tree.' }
    $bytes = [Text.Encoding]::UTF8.GetBytes($status + "`n" + $diff)
    return [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($bytes)).ToLowerInvariant()
}
function Test-ReleaseManifest([object]$Manifest, [string]$Head, [string]$TreeHash,
    [string]$ArtifactPath, [string]$MigrationPath) {
    if (-not $Manifest -or $Manifest.head -ne $Head -or $Manifest.treeHash -ne $TreeHash) { return $false }
    if (-not (Test-Path -LiteralPath $ArtifactPath -PathType Leaf)) { return $false }
    if ((Get-FileHash -Algorithm SHA256 -LiteralPath $ArtifactPath).Hash.ToLowerInvariant() -ne $Manifest.artifactSha256) { return $false }
    if ($Manifest.migrationSha256) {
        if (-not (Test-Path -LiteralPath $MigrationPath -PathType Leaf)) { return $false }
        if ((Get-FileHash -Algorithm SHA256 -LiteralPath $MigrationPath).Hash.ToLowerInvariant() -ne $Manifest.migrationSha256) { return $false }
    }
    return $true
}
function Test-PublishLayout([string]$Path) {
    foreach ($file in @('app/Miautrix.Mail.Web','worker/Miautrix.Mail.Worker','cli/Miautrix.Mail.Cli','admin/index.html','webmail/index.html')) {
        if (-not (Test-Path (Join-Path $Path $file))) { throw "Publish layout missing $file" }
    }
    foreach ($component in @('app','worker','cli')) {
        $runtime = Get-ChildItem (Join-Path $Path $component) -Filter '*.runtimeconfig.json' | Select-Object -First 1
        if (-not $runtime -or (Get-Content -Raw $runtime.FullName) -notmatch '"tfm"\s*:\s*"net10\.0"') { throw "$component runtimeconfig must target net10.0" }
    }
    foreach ($component in @('app','worker')) {
        if (-not (Test-Path (Join-Path (Join-Path $Path $component) 'MiautrixLicensingClient.dll'))) { throw "$component publish output is missing MiautrixLicensingClient.dll" }
    }
}
if ($LocalTest) {
    $id = Get-ReleaseId
    if ($id -notmatch '^v[A-Za-z0-9._-]+-[0-9a-f]+-\d{12}$') { throw "Release id format unexpected: $id" }
    $temp = Join-Path ([IO.Path]::GetTempPath()) "miautrix-release-layout-$([guid]::NewGuid().ToString('N'))"
    try {
        foreach ($d in @('app','worker','cli','admin','webmail')) { New-Item -ItemType Directory -Path (Join-Path $temp $d) -Force | Out-Null }
        foreach ($f in @('app/Miautrix.Mail.Web','worker/Miautrix.Mail.Worker','cli/Miautrix.Mail.Cli')) { New-Item -ItemType File -Path (Join-Path $temp $f) -Force | Out-Null }
        foreach ($d in @('app','worker','cli')) { Set-Content (Join-Path $temp "$d/test.runtimeconfig.json") '{"runtimeOptions":{"tfm":"net10.0"}}' }
        foreach ($d in @('app','worker')) { Set-Content (Join-Path $temp "$d/MiautrixLicensingClient.dll") 'test dll' }
        Set-Content (Join-Path $temp 'admin/index.html') 'admin'; Set-Content (Join-Path $temp 'webmail/index.html') 'webmail'
        Test-PublishLayout $temp
        $artifactTest = Join-Path $temp 'release.tar.gz'
        $migrationTest = Join-Path $temp 'migration-bundle'
        Set-Content $artifactTest 'artifact'; Set-Content $migrationTest 'bundle'
        $manifestTest = [pscustomobject]@{
            head='abc123'; treeHash='tree'; artifactSha256=(Get-FileHash -Algorithm SHA256 $artifactTest).Hash.ToLowerInvariant()
            migrationSha256=(Get-FileHash -Algorithm SHA256 $migrationTest).Hash.ToLowerInvariant()
        }
        if (-not (Test-ReleaseManifest $manifestTest 'abc123' 'tree' $artifactTest $migrationTest)) { throw 'Manifest matching test failed.' }
        if (Test-ReleaseManifest $manifestTest 'different' 'tree' $artifactTest $migrationTest) { throw 'Manifest HEAD mismatch test failed.' }
        Set-Content $artifactTest 'changed'
        if (Test-ReleaseManifest $manifestTest 'abc123' 'tree' $artifactTest $migrationTest) { throw 'Manifest checksum mismatch test failed.' }
        Write-Host "Local release plan test passed: $id; publish layout is complete. No network was used."
    } finally { if (Test-Path $temp) { Remove-Item -LiteralPath $temp -Recurse -Force } }
    exit 0
}
$ReleaseId = Get-ReleaseId
if ($ReleaseId -notmatch '^[A-Za-z0-9._-]+$') { throw 'Computed release ID contains unsupported characters.' }
if ($ConfigureNginx -and ($Rollback -or $Status)) { throw '-ConfigureNginx cannot be combined with -Rollback or -Status.' }
if ($Rollback -or $Status -or $ConfigureNginx) {
    if ($RestoreDatabase -and -not $Rollback) { throw '-RestoreDatabase requires -Rollback.' }
    # -ConfigureNginx only sets the nginx cache headers (one-time, idempotent); with -DryRun it shows the change without applying it.
    $Subcommand = if ($Rollback) { 'rollback' } elseif ($ConfigureNginx) { if ($DryRun) { 'nginx-cache --check' } else { 'nginx-cache' } } else { 'status' }
    if ($RestoreDatabase) { $Subcommand += ' --restore-db' }
    $script = Join-Path $PSScriptRoot 'lxc-release.sh'
    $opts = @('-o','StrictHostKeyChecking=accept-new')
    if ($SshKey) { $opts += @('-o','BatchMode=yes','-i',$SshKey) }
    $remoteScript = '/tmp/miautrix-lxc-release-admin.sh'
    & scp @($opts + @($script, "$TargetUser@$TargetIp`:$remoteScript"))
    if ($LASTEXITCODE -ne 0) { throw 'Could not upload release manager.' }
    & ssh @($opts + @("$TargetUser@$TargetIp", "sudo bash '$remoteScript' $Subcommand"))
    $code = $LASTEXITCODE
    & ssh @($opts + @("$TargetUser@$TargetIp", "rm -f '$remoteScript'")) 2>$null
    if ($code -ne 0) { throw "Remote $Subcommand failed." }
    exit 0
}
if (-not $AllowDirty) {
    $dirty = (& git -C $Repo status --porcelain -- . ':(exclude)graphify-out')
    if ($LASTEXITCODE -ne 0) { throw 'git status failed.' }
    if ($dirty) { throw 'Working tree must be clean; commit or pass -AllowDirty for a reviewed local snapshot.' }
}
$head = (& git -C $Repo rev-parse HEAD).Trim()
if ($LASTEXITCODE -ne 0 -or -not $head) { throw 'HEAD is unknown.' }
$treeHash = Get-ReleaseTreeHash
$sdkVersion = (& dotnet --version).Trim()
if ($LASTEXITCODE -ne 0) { throw 'Could not read the .NET SDK version.' }
$manifest = $null
$reuse = $false
if (-not $ForceRebuild) {
    $manifests = Get-ChildItem (Join-Path $Repo 'publish') -Filter '*.manifest.json' -File -ErrorAction SilentlyContinue |
        Sort-Object LastWriteTimeUtc -Descending
    foreach ($candidate in $manifests) {
        try { $candidateManifest = Get-Content -Raw $candidate.FullName | ConvertFrom-Json } catch { continue }
        $candidateArtifact = Join-Path $Repo "publish/$($candidateManifest.releaseId).tar.gz"
        $candidateMigration = Join-Path $Repo "publish/$($candidateManifest.releaseId)/migration-bundle"
        if ($candidateManifest.sdkVersion -eq $sdkVersion -and
            (Test-ReleaseManifest $candidateManifest $head $treeHash $candidateArtifact $candidateMigration)) {
            $manifest = $candidateManifest; $reuse = $true; break
        }
    }
}
if ($reuse) {
    $ReleaseId = $manifest.releaseId
    Write-Host "Reusing dry-run artifact and migration bundle for $ReleaseId (HEAD/tree/checksums match); build and tests skipped."
    $PublishRoot = Join-Path $Repo "publish/$ReleaseId"
    $archive = Join-Path $Repo "publish/$ReleaseId.tar.gz"
    $hash = $manifest.artifactSha256
} else {
    if ($ForceRebuild) { Write-Host 'ForceRebuild requested; rebuilding artifact and migration bundle.' }
    else { Write-Host 'No matching dry-run manifest; building and testing a fresh release.' }
    Invoke-Checked 'Build' { dotnet build (Join-Path $Repo 'Miautrix.Mail.sln') -warnaserror }
}
if (-not $reuse -and -not $SkipTests) {
    Invoke-Checked 'Unit tests' { dotnet test (Join-Path $Repo 'tests/Miautrix.Mail.UnitTests') }
    Invoke-Checked 'Security tests' { dotnet test (Join-Path $Repo 'tests/Miautrix.Mail.SecurityTests') }
    $db = $env:MIAUTRIX_DB_CONNECTION
    if ($db) {
        if ($db -match '(?i)(10\.11\.1\.52|miautrix-mail-pro)') { throw 'Refusing DB-backed tests because MIAUTRIX_DB_CONNECTION targets production.' }
        Invoke-Checked 'Integration tests' { dotnet test (Join-Path $Repo 'tests/Miautrix.Mail.IntegrationTests') }
        Invoke-Checked 'Protocol tests' { dotnet test (Join-Path $Repo 'tests/Miautrix.Mail.ProtocolTests') }
    }
    Invoke-Checked 'Webmail tests' { pnpm --filter webmail test }
    Invoke-Checked 'Admin tests' { pnpm --filter admin test -- --run }
}
if (-not $reuse) {
$PublishRoot = Join-Path $Repo "publish/$ReleaseId"
if (Test-Path $PublishRoot) { throw "Publish output already exists: $PublishRoot" }
New-Item -ItemType Directory -Path $PublishRoot -Force | Out-Null
    foreach ($pair in @(@('Web','src/Miautrix.Mail.Web/Miautrix.Mail.Web.csproj','app'),@('Worker','src/Miautrix.Mail.Worker/Miautrix.Mail.Worker.csproj','worker'),@('CLI','src/Miautrix.Mail.Cli/Miautrix.Mail.Cli.csproj','cli'))) {
        $dest = Join-Path $PublishRoot $pair[2]
        Invoke-Checked "Publish $($pair[0])" { dotnet publish (Join-Path $Repo $pair[1]) -c Release -r linux-x64 --self-contained true -o $dest }
    }
    Invoke-Checked 'Build admin' { pnpm --filter admin build }
    Invoke-Checked 'Build webmail' { pnpm --filter webmail build }
    Copy-Item (Join-Path $Repo 'admin/dist') (Join-Path $PublishRoot 'admin') -Recurse
    Copy-Item (Join-Path $Repo 'webmail/dist') (Join-Path $PublishRoot 'webmail') -Recurse
    Test-PublishLayout $PublishRoot
    $version = Get-ReleaseVersion
    $metadata = @{ id=$ReleaseId; version=$version; gitSha=$head; builtAtUtc=[DateTime]::UtcNow.ToString('o') } | ConvertTo-Json
    Set-Content -Path (Join-Path $PublishRoot 'RELEASE.json') -Value $metadata -Encoding utf8
    $archive = Join-Path $Repo "publish/$ReleaseId.tar.gz"
    $migrationPath = Join-Path $PublishRoot 'migration-bundle'
    $previousDbConnection = $env:MIAUTRIX_DB_CONNECTION
    $env:MIAUTRIX_DB_CONNECTION = 'Host=bundle-build.invalid;Database=unused;Username=unused'
    try {
        Invoke-Checked 'Build migration bundle' { dotnet ef migrations bundle --project (Join-Path $Repo 'src/Miautrix.Mail.Persistence') --startup-project (Join-Path $Repo 'src/Miautrix.Mail.Web') -r linux-x64 --self-contained --output $migrationPath }
    } finally { $env:MIAUTRIX_DB_CONNECTION = $previousDbConnection }
    $windowsTar = Join-Path $env:WINDIR 'System32/tar.exe'
    if (-not (Test-Path $windowsTar)) { $windowsTar = (Get-Command tar.exe -ErrorAction Stop).Source }
    & $windowsTar -czf $archive -C (Split-Path $PublishRoot) $ReleaseId
    if ($LASTEXITCODE -ne 0) { throw 'Artifact tar failed.' }
    $hash = (Get-FileHash -Algorithm SHA256 $archive).Hash.ToLowerInvariant()
    $migrationHash = (Get-FileHash -Algorithm SHA256 -LiteralPath $migrationPath).Hash.ToLowerInvariant()
    $manifest = [ordered]@{ releaseId=$ReleaseId; head=$head; treeHash=$treeHash; sdkVersion=$sdkVersion;
        timestampUtc=[DateTime]::UtcNow.ToString('o'); artifactSha256=$hash; migrationSha256=$migrationHash }
    $manifestPath = Join-Path $Repo "publish/$ReleaseId.manifest.json"
    Set-Content -LiteralPath $manifestPath -Value ($manifest | ConvertTo-Json) -Encoding utf8
}
$migrationPath = Join-Path $PublishRoot 'migration-bundle'
$remoteTmp = "/tmp/miautrix-release-$ReleaseId"
$scpOpts = @('-o','StrictHostKeyChecking=accept-new'); if ($SshKey) { $scpOpts += @('-o','BatchMode=yes','-i',$SshKey) }
try {
    & ssh @($scpOpts + @("$TargetUser@$TargetIp", "mkdir -p '$remoteTmp'"))
    if ($LASTEXITCODE -ne 0) { throw 'Remote temporary directory creation failed.' }
    & scp @($scpOpts + @((Join-Path $PSScriptRoot 'lxc-release.sh'), "$TargetUser@$TargetIp`:$remoteTmp/lxc-release.sh"))
    if ($LASTEXITCODE -ne 0) { throw 'Upload of release manager failed.' }
    & scp @($scpOpts + @($archive, "$TargetUser@$TargetIp`:$remoteTmp/$ReleaseId.tar.gz"))
    if ($LASTEXITCODE -ne 0) { throw 'Artifact upload failed.' }
    $remoteBase = "set -e; cd '$remoteTmp'; printf '%s  %s.tar.gz\n' '$hash' '$ReleaseId' | sha256sum -c -; mkdir -p upload; tar -xzf '$ReleaseId.tar.gz' -C upload"
    $uploadPath = "$remoteTmp/upload/$ReleaseId"
    $remote = "$remoteBase; bash lxc-release.sh preflight --release-id '$ReleaseId' --upload '$uploadPath'"
    if ($DryRun) {
        & ssh @($scpOpts + @("$TargetUser@$TargetIp", "$remote; bash lxc-release.sh status"))
        if ($LASTEXITCODE -ne 0) { throw 'Dry-run preflight/status failed.' }
        Write-Host "Dry run complete for $ReleaseId. No backup, switch, or migration was run."
        exit 0
    }
    & ssh @($scpOpts + @("$TargetUser@$TargetIp", "$remote; bash lxc-release.sh backup --release-id '$ReleaseId'"))
    if ($LASTEXITCODE -ne 0) { throw 'Remote preflight or backup failed.' }
    if ($RunMigrations) {
        & scp @($scpOpts + @($migrationPath, "$TargetUser@$TargetIp`:$remoteTmp/migration-bundle"))
        if ($LASTEXITCODE -ne 0) { throw 'Migration bundle upload failed.' }
        $migration = "cd '$remoteTmp'; bash lxc-release.sh migrate --bundle '$remoteTmp/migration-bundle'"
        & ssh @($scpOpts + @("$TargetUser@$TargetIp", $migration))
        if ($LASTEXITCODE -ne 0) { throw 'Remote migration failed.' }
    }
    $stage = "cd '$remoteTmp'; bash lxc-release.sh stage --release-id '$ReleaseId' --upload '$uploadPath'"
    & ssh @($scpOpts + @("$TargetUser@$TargetIp", $stage))
    if ($LASTEXITCODE -ne 0) {
        & ssh @($scpOpts + @("$TargetUser@$TargetIp", "rm -rf '/opt/miautrix-mail/releases/$ReleaseId'")) 2>$null
        throw "Remote stage failed; partial release removed if present, no rollback was attempted. Database dump remains in /opt/miautrix-mail/backups."
    }
    $switchAttempted = $true
    & ssh @($scpOpts + @("$TargetUser@$TargetIp", "cd '$remoteTmp'; bash lxc-release.sh switch --release-id '$ReleaseId'"))
    if ($LASTEXITCODE -ne 0) {
        & ssh @($scpOpts + @("$TargetUser@$TargetIp", "bash /tmp/miautrix-release-$ReleaseId/lxc-release.sh rollback"))
        throw "Remote switch failed; rollback attempted. Database dump remains in /opt/miautrix-mail/backups; inspect server status."
    }
    & ssh @($scpOpts + @("$TargetUser@$TargetIp", "bash /tmp/miautrix-release-$ReleaseId/lxc-release.sh verify"))
    if ($LASTEXITCODE -ne 0) {
        & ssh @($scpOpts + @("$TargetUser@$TargetIp", "bash /tmp/miautrix-release-$ReleaseId/lxc-release.sh rollback"))
        throw "Remote verify failed; rollback attempted. Database dump remains in /opt/miautrix-mail/backups; inspect server status."
    }
    if (-not $SkipCleanup) {
        & ssh @($scpOpts + @("$TargetUser@$TargetIp", "bash /tmp/miautrix-release-$ReleaseId/lxc-release.sh cleanup --keep 2"))
        if ($LASTEXITCODE -ne 0) { throw 'Deploy verified but cleanup failed; release retained.' }
    }
    & ssh @($scpOpts + @("$TargetUser@$TargetIp", "bash /tmp/miautrix-release-$ReleaseId/lxc-release.sh status"))
    if ($LASTEXITCODE -ne 0) { throw 'Final remote status failed.' }
} finally {
    if ($remoteTmp) {
        & ssh @($scpOpts + @("$TargetUser@$TargetIp", "rm -rf '$remoteTmp'")) 2>$null
    }
}
