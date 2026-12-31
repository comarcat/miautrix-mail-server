[CmdletBinding()]
param([switch]$CleanStaging)
$ErrorActionPreference = 'Stop'
if ($PSVersionTable.PSVersion.Major -lt 7) { throw 'PowerShell 7 or newer is required.' }
$repo = Split-Path -Parent $PSScriptRoot
function Invoke-Checked([string]$Label, [scriptblock]$Action) {
    Write-Host "== $Label =="
    & $Action
    if ($LASTEXITCODE -ne 0) { throw "$Label failed with exit code $LASTEXITCODE" }
}

$versionMatch = Select-String -Path (Join-Path $repo 'CHANGELOG.md') -Pattern '^## \[([^\]]+)\]' | Select-Object -First 1
if (-not $versionMatch) { throw 'Could not read top CHANGELOG version.' }
$version = $versionMatch.Matches[0].Groups[1].Value
$gitSha = (& git -C $repo rev-parse HEAD).Trim()
if ($LASTEXITCODE -ne 0 -or -not $gitSha) { throw 'HEAD is unavailable.' }
$sha = (& git -C $repo rev-parse --short HEAD).Trim()
if ($LASTEXITCODE -ne 0 -or -not $sha) { throw 'HEAD short SHA is unavailable.' }
$packageName = "miautrix-mail-community-$version-win-x64"
$distRoot = Join-Path $repo 'dist'
$publishRoot = Join-Path $distRoot $packageName
$null = New-Item -ItemType Directory -Path $distRoot -Force
$zipPath = "$publishRoot.zip"
$checksumPath = "$zipPath.sha256"
if (Test-Path $publishRoot) {
    if (-not $CleanStaging) { throw "Package staging already exists: $publishRoot (use -CleanStaging to rebuild it)." }
    $resolvedDist = [IO.Path]::GetFullPath($distRoot).TrimEnd([IO.Path]::DirectorySeparatorChar)
    $resolvedStage = [IO.Path]::GetFullPath($publishRoot).TrimEnd([IO.Path]::DirectorySeparatorChar)
    if ([IO.Path]::GetDirectoryName($resolvedStage) -ne $resolvedDist -or [IO.Path]::GetFileName($resolvedStage) -ne $packageName) { throw "Refusing to clean unexpected staging path: $resolvedStage" }
    Remove-Item -LiteralPath $resolvedStage -Recurse -Force
}
New-Item -ItemType Directory -Path $publishRoot -Force | Out-Null
$licenseClientSource = Join-Path $repo 'lib/MiautrixLicensingClient/2.1.0/MiautrixLicensingClient.dll'
$licenseClientOriginal = $null
try {
    Invoke-Checked 'Clean Release outputs' { dotnet clean (Join-Path $repo 'Miautrix.Mail.sln') -c Release }
    Invoke-Checked 'Build solution without debug symbols' { dotnet build (Join-Path $repo 'Miautrix.Mail.sln') -c Release -p:DebugType=None -p:DebugSymbols=false -warnaserror }
    Invoke-Checked 'Unit tests' { dotnet test (Join-Path $repo 'tests/Miautrix.Mail.UnitTests') -c Release --no-build }
    $licenseClientOriginal = [IO.File]::ReadAllBytes($licenseClientSource)
    $licenseClientBuildBytes = [byte[]]$licenseClientOriginal.Clone()
    $licenseClientRaw = [Text.Encoding]::ASCII.GetString($licenseClientBuildBytes)
    $sourcePdbPaths = [regex]::Matches($licenseClientRaw, '(?i)[A-Z]:\\Users\\[^\x00]{1,512}?\.pdb')
    foreach ($sourcePdbPath in $sourcePdbPaths) {
        $replacement = [Text.Encoding]::ASCII.GetBytes('C:\release\redacted.pdb'.PadRight($sourcePdbPath.Length))
        [Buffer]::BlockCopy($replacement, 0, $licenseClientBuildBytes, $sourcePdbPath.Index, $sourcePdbPath.Length)
    }
    if ($sourcePdbPaths.Count -gt 0) { [IO.File]::WriteAllBytes($licenseClientSource, $licenseClientBuildBytes) }
    foreach ($entry in @(
        @{ Name='web'; Project='src/Miautrix.Mail.Web/Miautrix.Mail.Web.csproj' },
        @{ Name='worker'; Project='src/Miautrix.Mail.Worker/Miautrix.Mail.Worker.csproj' },
        @{ Name='cli'; Project='src/Miautrix.Mail.Cli/Miautrix.Mail.Cli.csproj' },
        @{ Name='seeder'; Project='src/Miautrix.Mail.Seeder/Miautrix.Mail.Seeder.csproj' }
    )) {
        Invoke-Checked "Publish $($entry.Name)" {
            dotnet publish (Join-Path $repo $entry.Project) -c Release -r win-x64 --self-contained true -p:PublishSingleFile=true -p:DebugType=None -p:DebugSymbols=false -o (Join-Path $publishRoot $entry.Name)
        }
    }
    Invoke-Checked 'Build admin frontend' { pnpm --filter admin build }
    Invoke-Checked 'Build webmail frontend' { pnpm --filter webmail build }
    Copy-Item (Join-Path $repo 'admin/dist') (Join-Path $publishRoot 'admin') -Recurse
    Copy-Item (Join-Path $repo 'webmail/dist') (Join-Path $publishRoot 'webmail') -Recurse
    # The design-time factory only needs a non-empty value; no connection is opened while bundling.
    $previousDbConnection = $env:MIAUTRIX_DB_CONNECTION
    $env:MIAUTRIX_DB_CONNECTION = 'Host=bundle-build.invalid;Database=unused;Username=unused'
    try {
        $previousDebugType = $env:DebugType
        $previousDebugSymbols = $env:DebugSymbols
        $env:DebugType = 'None'
        $env:DebugSymbols = 'false'
        Invoke-Checked 'Build self-contained EF migrations bundle' {
            dotnet ef migrations bundle --no-build --configuration Release --project (Join-Path $repo 'src/Miautrix.Mail.Persistence') --startup-project (Join-Path $repo 'src/Miautrix.Mail.Web') --self-contained -r win-x64 --output (Join-Path $publishRoot 'efbundle.exe')
        }
        $env:DebugType = $previousDebugType
        $env:DebugSymbols = $previousDebugSymbols
    } finally {
        $env:MIAUTRIX_DB_CONNECTION = $previousDbConnection
    }
    Copy-Item (Join-Path $PSScriptRoot 'windows/install.ps1') $publishRoot
    Copy-Item (Join-Path $PSScriptRoot 'windows/uninstall.ps1') $publishRoot
    Copy-Item (Join-Path $PSScriptRoot 'windows/README-WINDOWS.md') (Join-Path $publishRoot 'README.md')
    Copy-Item (Join-Path $repo 'docs/WINDOWS-INSTALL.md') (Join-Path $publishRoot 'INSTALL.md')
    Copy-Item (Join-Path $repo 'LICENSE') $publishRoot -ErrorAction SilentlyContinue
    foreach ($asset in @('admin/images/LogoIcon.png','webmail/images/login-logo.png','webmail/version.json')) {
        if (-not (Test-Path -LiteralPath (Join-Path $publishRoot $asset) -PathType Leaf)) { throw "Built UI references a missing required asset: $asset" }
    }
    Get-ChildItem -LiteralPath $publishRoot -Recurse -File -Filter '*.pdb' | Remove-Item -Force
    $forbidden = @('(?i)(^|[\\/])\.env($|[.])','(?i)cloudflare\.env','(?i)\.(pem|pfx|p12|key|crt|cer|pdb)$','(?i)graphify-out','(?i)(^|[\\/])(test-data|testdata|fixtures)([\\/]|$)','(?i)(^|[\\/])\.git([\\/]|$)','(?i)(^|[\\/])(prod|production)[-_ ]?(host|hostname|ip)')
    $violations = @(Get-ChildItem -LiteralPath $publishRoot -Recurse -File | Where-Object { $relative = $_.FullName.Substring($publishRoot.Length); foreach ($pattern in $forbidden) { if ($relative -match $pattern) { return $true } }; return $false })
    if ($violations.Count) { throw "Forbidden files in staging: $($violations.FullName -join ', ')" }
    $contentPatterns = [ordered]@{
        local_user_path = '(?i)[A-Z]:\\Users\\'
        workspace_path = '(?i)(?:^|[\\/])workspaces[\\/]'
        private_ipv4_10 = '\b10\.(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]\d?)\b'
        private_ipv4_192_168 = '\b192\.168\.(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]\d?)\b'
        tenant_token = 'cfat_'
        password_assignment = '(?i)\b(?:Password|Pwd)\s*=\s*[^;\s"'']+'
        licensing_default = '(?i)miautrix\.tech'
        hardcoded_seed_identity = '(?i)(?:admin@miautrix\.org|miautrix\.org)'
    }
    if (-not (Get-Command rg -ErrorAction SilentlyContinue)) { throw 'ripgrep (rg) is required for the staging content scan.' }
    foreach ($licenseDll in (Get-ChildItem -LiteralPath $publishRoot -Recurse -File -Filter 'MiautrixLicensingClient.dll')) {
        $bytes = [IO.File]::ReadAllBytes($licenseDll.FullName)
        $raw = [Text.Encoding]::ASCII.GetString($bytes)
        $debugPaths = [regex]::Matches($raw, '(?i)[A-Z]:\\Users\\[^\x00]{1,512}?\.pdb')
        foreach ($debugPath in $debugPaths) {
            $replacement = [Text.Encoding]::ASCII.GetBytes('C:\release\redacted.pdb'.PadRight($debugPath.Length))
            [Buffer]::BlockCopy($replacement, 0, $bytes, $debugPath.Index, $debugPath.Length)
        }
        if ($debugPaths.Count -gt 0) { [IO.File]::WriteAllBytes($licenseDll.FullName, $bytes) }
    }
    $contentHits = [Collections.Generic.List[string]]::new()
    foreach ($check in $contentPatterns.GetEnumerator()) {
        $matches = @(& rg -a -l --no-messages --hidden --no-ignore -- $check.Value $publishRoot)
        if ($LASTEXITCODE -gt 1) { throw "Content scan failed for pattern $($check.Key) (rg exit $LASTEXITCODE)." }
        foreach ($match in $matches) {
            $relative = $match.Substring($publishRoot.Length).TrimStart([char[]](92,47))
            if ($check.Key -eq 'licensing_default' -and $relative -match '^(web|worker|cli)[\\/]') { continue }
            if ($check.Key -eq 'private_ipv4_10') {
                $addresses = @(& rg -a -o --no-filename --no-line-number -- $check.Value $match)
                if ($addresses.Count -gt 0 -and @($addresses | Where-Object { $_ -ne '10.0.0.15' }).Count -eq 0) { continue }
            }
            $contentHits.Add("$relative : $($check.Key)")
        }
    }
    $identityPattern = '(?i)(?:admin@miautrix\.org|miautrix\.org)'
    foreach ($file in Get-ChildItem -LiteralPath $publishRoot -Recurse -File) {
        $bytes = [IO.File]::ReadAllBytes($file.FullName)
        $utf16le = [Text.Encoding]::Unicode.GetString($bytes)
        $utf16leOddOffset = if ($bytes.Length -gt 1) { [Text.Encoding]::Unicode.GetString($bytes, 1, $bytes.Length - 1) } else { '' }
        if ([Text.RegularExpressions.Regex]::IsMatch($utf16le, $identityPattern) -or [Text.RegularExpressions.Regex]::IsMatch($utf16leOddOffset, $identityPattern)) { $contentHits.Add("$($file.FullName.Substring($publishRoot.Length)) : hardcoded_seed_identity_utf16le") }
    }
    if ($contentHits.Count) { throw "Forbidden content matches (file and pattern only):`n$($contentHits -join "`n")" }
    $pdbFiles = @(Get-ChildItem -LiteralPath $publishRoot -Recurse -File -Filter '*.pdb')
    if ($pdbFiles.Count) { throw "PDB files remain in package staging: $($pdbFiles.FullName -join ', ')" }
    Write-Host 'Forbidden content scan: 0 hits; PDB files: 0.'
    $release = [ordered]@{ id=$packageName; gitSha=$gitSha; builtAtUtc=[DateTime]::UtcNow.ToString('o'); tfm='net10.0'; rid='win-x64' }
    $release | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $publishRoot 'RELEASE.json') -Encoding utf8
    if (Test-Path $zipPath) { Remove-Item -LiteralPath $zipPath -Force }
    Compress-Archive -Path (Join-Path $publishRoot '*') -DestinationPath $zipPath -CompressionLevel Optimal
    $hash = (Get-FileHash -Algorithm SHA256 -LiteralPath $zipPath).Hash.ToLowerInvariant()
    [IO.File]::WriteAllText($checksumPath, "$hash  $(Split-Path -Leaf $zipPath)`n", [Text.Encoding]::ASCII)
    Write-Host "Package: $zipPath"
    Write-Host "Size: $((Get-Item $zipPath).Length) bytes"
    Write-Host "SHA256: $hash"
    Write-Host 'Top-level contents:'
    Get-ChildItem -LiteralPath $publishRoot | Select-Object -ExpandProperty Name
} catch {
    if (Test-Path $publishRoot) { Remove-Item -LiteralPath $publishRoot -Recurse -Force }
    throw
} finally {
    if ($null -ne $licenseClientOriginal) { [IO.File]::WriteAllBytes($licenseClientSource, $licenseClientOriginal) }
}
