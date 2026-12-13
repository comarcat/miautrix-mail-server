BeforeAll {
    $source = Join-Path $PSScriptRoot 'deploy-release.ps1'
    $tokens = $null; $parseErrors = $null
    $ast = [System.Management.Automation.Language.Parser]::ParseFile($source, [ref]$tokens, [ref]$parseErrors)
    if ($parseErrors) { throw ($parseErrors | Out-String) }
    $functionAst = $ast.Find({ param($node) $node -is [System.Management.Automation.Language.FunctionDefinitionAst] -and $node.Name -eq 'Test-ReleaseManifest' }, $true)
    . ([scriptblock]::Create($functionAst.Extent.Text))
}

Describe 'Test-ReleaseManifest' {
    It 'accepts matching HEAD/tree and artifact plus bundle checksums' {
        $artifact = Join-Path $TestDrive 'release.tar.gz'; $bundle = Join-Path $TestDrive 'migration-bundle'
        Set-Content $artifact 'archive'; Set-Content $bundle 'bundle'
        $manifest = [pscustomobject]@{
            head='abc'; treeHash='tree'; artifactSha256=(Get-FileHash $artifact -Algorithm SHA256).Hash.ToLowerInvariant()
            migrationSha256=(Get-FileHash $bundle -Algorithm SHA256).Hash.ToLowerInvariant()
        }
        Test-ReleaseManifest $manifest 'abc' 'tree' $artifact $bundle | Should -BeTrue
    }

    It 'rejects a mismatched HEAD or artifact checksum' {
        $artifact = Join-Path $TestDrive 'bad.tar.gz'; $bundle = Join-Path $TestDrive 'bundle'
        Set-Content $artifact 'archive'; Set-Content $bundle 'bundle'
        $manifest = [pscustomobject]@{ head='abc'; treeHash='tree'; artifactSha256='bad'; migrationSha256=$null }
        Test-ReleaseManifest $manifest 'other' 'tree' $artifact $bundle | Should -BeFalse
        Test-ReleaseManifest $manifest 'abc' 'tree' $artifact $bundle | Should -BeFalse
    }
}
