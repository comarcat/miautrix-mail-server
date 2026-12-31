[CmdletBinding()]
param()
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
$packageName = "miautrix-mail-community-$version-linux-x64"
$distRoot = Join-Path $repo 'dist'
$stage = Join-Path $distRoot $packageName
$archive = Join-Path $distRoot "$packageName.tar.gz"
$checksum = "$archive.sha256"
if (Test-Path $stage) { Remove-Item -LiteralPath $stage -Recurse -Force }
New-Item -ItemType Directory -Path $stage -Force | Out-Null
$previousDb = $env:MIAUTRIX_DB_CONNECTION
try {
    Invoke-Checked 'Clean Release outputs' { dotnet clean (Join-Path $repo 'Miautrix.Mail.sln') -c Release }
    Invoke-Checked 'Build solution without debug symbols' { dotnet build (Join-Path $repo 'Miautrix.Mail.sln') -c Release -p:DebugType=None -p:DebugSymbols=false -warnaserror }
    Invoke-Checked 'Unit tests' { dotnet test (Join-Path $repo 'tests/Miautrix.Mail.UnitTests') -c Release --no-build }
    foreach ($entry in @(
        @{ Name='web'; Project='src/Miautrix.Mail.Web/Miautrix.Mail.Web.csproj' },
        @{ Name='worker'; Project='src/Miautrix.Mail.Worker/Miautrix.Mail.Worker.csproj' },
        @{ Name='cli'; Project='src/Miautrix.Mail.Cli/Miautrix.Mail.Cli.csproj' },
        @{ Name='seeder'; Project='src/Miautrix.Mail.Seeder/Miautrix.Mail.Seeder.csproj' }
    )) {
        Invoke-Checked "Publish linux-x64 $($entry.Name)" {
            dotnet publish (Join-Path $repo $entry.Project) -c Release -r linux-x64 --self-contained true -p:PublishSingleFile=true -p:DebugType=None -p:DebugSymbols=false -o (Join-Path $stage $entry.Name)
        }
    }
    Invoke-Checked 'Build admin frontend' { pnpm --filter admin build }
    Invoke-Checked 'Build webmail frontend' { pnpm --filter webmail build }
    Copy-Item (Join-Path $repo 'admin/dist') (Join-Path $stage 'admin') -Recurse
    Copy-Item (Join-Path $repo 'webmail/dist') (Join-Path $stage 'webmail') -Recurse
    $env:MIAUTRIX_DB_CONNECTION = 'Host=bundle-build.invalid;Database=unused;Username=unused'
    $previousDebugType = $env:DebugType; $previousDebugSymbols = $env:DebugSymbols
    $env:DebugType = 'None'; $env:DebugSymbols = 'false'
    try {
        Invoke-Checked 'Build self-contained linux-x64 EF migrations bundle' {
            dotnet ef migrations bundle --no-build --configuration Release --project (Join-Path $repo 'src/Miautrix.Mail.Persistence') --startup-project (Join-Path $repo 'src/Miautrix.Mail.Web') --self-contained -r linux-x64 --output (Join-Path $stage 'efbundle')
        }
    } finally { $env:DebugType = $previousDebugType; $env:DebugSymbols = $previousDebugSymbols }
    Copy-Item (Join-Path $PSScriptRoot 'linux/install.sh') $stage
    Copy-Item (Join-Path $PSScriptRoot 'linux/uninstall.sh') $stage
    Copy-Item (Join-Path $PSScriptRoot 'linux/miautrix-mail.service') $stage
    Copy-Item (Join-Path $PSScriptRoot 'linux/miautrix-mail-worker.service') $stage
    Copy-Item (Join-Path $PSScriptRoot 'linux/miautrix-mail.conf') $stage
    Copy-Item (Join-Path $PSScriptRoot 'linux/miautrix-mail-certbot-deploy.sh') $stage
    Copy-Item (Join-Path $PSScriptRoot 'linux/README.md') (Join-Path $stage 'README.md')
    Copy-Item (Join-Path $repo 'docs/LINUX-INSTALL.md') (Join-Path $stage 'INSTALL.md')
    Copy-Item (Join-Path $repo 'LICENSE') $stage -ErrorAction SilentlyContinue
    foreach ($asset in @('admin/images/LogoIcon.png','webmail/images/login-logo.png','webmail/version.json')) {
        if (-not (Test-Path -LiteralPath (Join-Path $stage $asset) -PathType Leaf)) { throw "Built UI references missing asset: $asset" }
    }
    Get-ChildItem -LiteralPath $stage -Recurse -File -Filter '*.pdb' | Remove-Item -Force
    foreach ($licenseDll in (Get-ChildItem -LiteralPath $stage -Recurse -File -Filter 'MiautrixLicensingClient.dll')) {
        $bytes = [IO.File]::ReadAllBytes($licenseDll.FullName)
        $raw = [Text.Encoding]::ASCII.GetString($bytes)
        $debugPaths = [regex]::Matches($raw, '(?i)[A-Z]:\\Users\\[^\x00]{1,512}?\.pdb')
        foreach ($debugPath in $debugPaths) {
            $replacement = [Text.Encoding]::ASCII.GetBytes('C:\release\redacted.pdb'.PadRight($debugPath.Length))
            [Buffer]::BlockCopy($replacement, 0, $bytes, $debugPath.Index, $debugPath.Length)
        }
        if ($debugPaths.Count -gt 0) { [IO.File]::WriteAllBytes($licenseDll.FullName, $bytes) }
    }
    foreach ($singleFile in @('web/Miautrix.Mail.Web','worker/Miautrix.Mail.Worker','cli/Miautrix.Mail.Cli','seeder/Miautrix.Mail.Seeder','efbundle')) {
        $binaryPath = Join-Path $stage $singleFile
        if (-not (Test-Path -LiteralPath $binaryPath -PathType Leaf)) { continue }
        $bytes = [IO.File]::ReadAllBytes($binaryPath)
        $raw = [Text.Encoding]::ASCII.GetString($bytes)
        $debugPaths = [regex]::Matches($raw, '(?i)[A-Z]:\\Users\\[^\x00]{1,512}?\.pdb')
        foreach ($debugPath in $debugPaths) {
            $replacement = [Text.Encoding]::ASCII.GetBytes('C:\release\redacted.pdb'.PadRight($debugPath.Length))
            [Buffer]::BlockCopy($replacement, 0, $bytes, $debugPath.Index, $debugPath.Length)
        }
        if ($debugPaths.Count -gt 0) { [IO.File]::WriteAllBytes($binaryPath, $bytes) }
    }
    $forbidden = @('(?i)(^|[\\/])\.env($|[.])','(?i)cloudflare\.env','(?i)\.(pem|pfx|p12|key|crt|cer|pdb)$','(?i)graphify-out','(?i)(^|[\\/])(test-data|testdata|fixtures)([\\/]|$)','(?i)(^|[\\/])\.git([\\/]|$)','(?i)(prod|production)[-_ ]?(host|hostname|ip)')
    $violations = @(Get-ChildItem -LiteralPath $stage -Recurse -File | Where-Object { $rel=$_.FullName.Substring($stage.Length); foreach($p in $forbidden){if($rel -match $p){return $true}}; return $false })
    if ($violations.Count) { throw "Forbidden files: $($violations.FullName -join ', ')" }
    if (-not (Get-Command rg -ErrorAction SilentlyContinue)) { throw 'ripgrep (rg) is required for the package scan.' }
    $patterns = [ordered]@{
        local_user_path='(?i)[A-Z]:\\Users\\'; workspace_path='(?i)(?:^|[\\/])workspaces[\\/]'
        private_ipv4_10='\b10\.(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]\d?)\b'
        private_ipv4_192_168='\b192\.168\.(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]\d?)\b'
        private_ipv4_172='\b172\.(?:1[6-9]|2\d|3[01])\.(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]\d?)\b'
        tenant_token='cfat_'; password_assignment='(?i)\b(?:Password|Pwd)\s*=\s*[^;\s"'']+'
        production_host='(?i)(?:[a-z0-9-]+\.)*miautrix\.tech'
        hardcoded_seed_identity='(?i)(?:admin@miautrix\.org|miautrix\.org)'
    }
    $hits = [Collections.Generic.List[string]]::new()
    foreach ($check in $patterns.GetEnumerator()) {
        $matches = @(& rg -a -l --no-messages --hidden --no-ignore -- $check.Value $stage)
        if ($LASTEXITCODE -gt 1) { throw "Scan failed ($($check.Key), exit $LASTEXITCODE)." }
        foreach ($match in $matches) {
            $relative = $match.Substring($stage.Length).TrimStart([char[]](92,47))
            if ($check.Key -eq 'production_host' -and $relative -match '^(web|worker|cli|seeder)[\\/]') { continue }
            if ($check.Key -eq 'private_ipv4_10') {
                $addresses = @(& rg -a -o --no-filename --no-line-number -- $check.Value $match)
                if ($addresses.Count -gt 0 -and @($addresses | Where-Object { $_ -ne '10.0.0.15' }).Count -eq 0) { continue }
            }
            $hits.Add("$relative : $($check.Key)")
        }
    }
    $identityPattern = '(?i)(?:admin@miautrix\.org|miautrix\.org)'
    foreach ($file in Get-ChildItem -LiteralPath $stage -Recurse -File) {
        $bytes = [IO.File]::ReadAllBytes($file.FullName)
        $utf16le = [Text.Encoding]::Unicode.GetString($bytes)
        $utf16leOddOffset = if ($bytes.Length -gt 1) { [Text.Encoding]::Unicode.GetString($bytes, 1, $bytes.Length - 1) } else { '' }
        if ([Text.RegularExpressions.Regex]::IsMatch($utf16le, $identityPattern) -or [Text.RegularExpressions.Regex]::IsMatch($utf16leOddOffset, $identityPattern)) { $hits.Add("$($file.FullName.Substring($stage.Length)) : hardcoded_seed_identity_utf16le") }
    }
    if ($hits.Count) { throw "Forbidden content matches:`n$($hits -join "`n")" }
    $pdbs = @(Get-ChildItem -LiteralPath $stage -Recurse -File -Filter '*.pdb')
    if ($pdbs.Count) { throw 'PDB files remain.' }
    Write-Host 'Forbidden-file/content scan: 0 hits; PDB files: 0.'
    $gitSha = (& git -C $repo rev-parse HEAD).Trim()
    $release = [ordered]@{ id=$packageName; version=$version; gitSha=$gitSha; builtAtUtc=[DateTime]::UtcNow.ToString('o'); tfm='net10.0'; rid='linux-x64' }
    $release | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $stage 'RELEASE.json') -Encoding utf8
    $python = Get-Command python -ErrorAction SilentlyContinue
    if (-not $python) { $python = Get-Command python3 -ErrorAction SilentlyContinue }
    if (-not $python) { throw 'Python 3 is required to create tar entries with explicit Unix modes.' }
    $tarWriter = Join-Path $distRoot 'write-linux-tar.py'
    @'
import os, sys, tarfile
stage, archive, top = sys.argv[1:]
exec_files = {"install.sh", "uninstall.sh", "miautrix-mail-certbot-deploy.sh", "efbundle", "web/Miautrix.Mail.Web", "worker/Miautrix.Mail.Worker", "cli/Miautrix.Mail.Cli", "seeder/Miautrix.Mail.Seeder"}
with tarfile.open(archive, "w:gz", format=tarfile.PAX_FORMAT) as out:
    for root, dirs, files in os.walk(stage):
        dirs.sort(); files.sort()
        for name in [""] + files:
            path = os.path.join(root, name) if name else root
            rel = os.path.relpath(path, stage).replace(os.sep, "/")
            info = out.gettarinfo(path, arcname=f"{top}/{rel}" if rel != "." else top)
            if info.isdir(): info.mode = 0o755
            elif rel in exec_files: info.mode = 0o755
            else: info.mode = 0o644
            if info.isfile():
                with open(path, "rb") as source: out.addfile(info, source)
            else: out.addfile(info)
'@ | Set-Content -LiteralPath $tarWriter -Encoding utf8
    if (Test-Path $archive) { Remove-Item -LiteralPath $archive -Force }
    Invoke-Checked 'Create gzip tar with explicit Unix modes' { & $python.Source $tarWriter $stage $archive $packageName }
    Remove-Item -LiteralPath $tarWriter -Force
    $hash = (Get-FileHash -Algorithm SHA256 -LiteralPath $archive).Hash.ToLowerInvariant()
    [IO.File]::WriteAllText($checksum, "$hash  $(Split-Path -Leaf $archive)`n", [Text.Encoding]::ASCII)
    Write-Host "Package: $archive"
    Write-Host "Size: $((Get-Item $archive).Length) bytes"
    Write-Host "SHA256: $hash"
    Invoke-Checked 'List archive and modes' { tar -tvzf $archive }
} catch {
    Remove-Item -LiteralPath (Join-Path $distRoot 'write-linux-tar.py') -Force -ErrorAction SilentlyContinue
    throw
} finally { $env:MIAUTRIX_DB_CONNECTION = $previousDb }
