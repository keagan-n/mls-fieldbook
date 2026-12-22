# Run from a trusted checkout with powershell -File .\Setup.ps1
$ErrorActionPreference = 'Stop'
$tools = Join-Path $PSScriptRoot '.fieldbook-tools'
$version = 'v2026.12.14'
$arch = if ($env:PROCESSOR_ARCHITEW6432) { $env:PROCESSOR_ARCHITEW6432 } else { $env:PROCESSOR_ARCHITECTURE }
switch ($arch) {
    'AMD64' { $platform = 'x64'; $hash = 'd7f543f4e81e0e9eb1005ee196013663e12236841cc2fe4b2fb0ce43b7f474d6' }
    'ARM64' { $platform = 'arm64'; $hash = '4e61162cf18c40cdbb6f404a80ea3d7affb06442b34ee098b347cedbd2bf54fe' }
    default { throw 'MLS Fieldbook supports Windows x64 and ARM64.' }
}
function Test-FieldbookNode {
    if (!(Get-Command node.exe -ErrorAction SilentlyContinue) -or !(Get-Command npm.cmd -ErrorAction SilentlyContinue)) { return $false }
    $v = & node.exe -p 'process.versions.node'
    if ($LASTEXITCODE -ne 0) { return $false }
    $v = [version]$v
    & npm.cmd --version | Out-Null
    return ($LASTEXITCODE -eq 0 -and (($v.Major -eq 22 -and $v.Minor -ge 18) -or $v.Major -eq 24 -or $v.Major -ge 26))
}
function Find-FieldbookPython {
    foreach ($name in 'python3.exe','python.exe') {
        $cmd = Get-Command $name -ErrorAction SilentlyContinue
        if (!$cmd -or $cmd.Source -like '*\Microsoft\WindowsApps\*') { continue }
        & $cmd.Source -c 'import sys; sys.exit(sys.version_info < (3,11))'
        if ($LASTEXITCODE -eq 0) { return $cmd.Source }
    }
}
function Invoke-FieldbookNpm {
    & npm.cmd @args
    if ($LASTEXITCODE -ne 0) { throw "npm $args failed with exit code $LASTEXITCODE" }
}
$keys = 'PATH','MISE_DATA_DIR','MISE_CACHE_DIR','MISE_CONFIG_DIR','MISE_STATE_DIR','MISE_NODE_VERIFY','MISE_NODE_GPG_VERIFY','MISE_PYTHON_GITHUB_ATTESTATIONS','FIELDBOOK_PYTHON'
$old = @{}
foreach ($key in $keys) { $old[$key] = [Environment]::GetEnvironmentVariable($key) }
Push-Location $PSScriptRoot
try {
    $needs = @()
    if (!(Test-FieldbookNode)) { $needs += 'node@24' }
    if (!(Find-FieldbookPython)) { $needs += 'python@3.13' }
    New-Item -ItemType Directory -Force -Path "$tools\bin" | Out-Null
    if ($needs.Count) {
        Write-Host "Preparing $needs locally..."
        Set-Location -LiteralPath $tools
        $mise = Join-Path $tools 'mise.exe'
        if (!(Test-Path -LiteralPath $mise) -or (Get-FileHash -LiteralPath $mise -Algorithm SHA256).Hash -ne $hash) {
            $temp = Join-Path $tools ([IO.Path]::GetRandomFileName())
            try {
                Invoke-WebRequest -UseBasicParsing -Uri "https://github.com/jdx/mise/releases/download/$version/mise-$version-windows-$platform.exe" -OutFile $temp
                if ((Get-FileHash -LiteralPath $temp -Algorithm SHA256).Hash -ne $hash) { throw 'mise checksum mismatch. Stopping.' }
                Move-Item -LiteralPath $temp -Destination $mise -Force
            } finally {
                if (Test-Path -LiteralPath $temp) { Remove-Item -LiteralPath $temp }
            }
        }
        $env:MISE_DATA_DIR = "$tools\data"
        $env:MISE_CACHE_DIR = "$tools\cache"
        $env:MISE_CONFIG_DIR = "$tools\config"
        $env:MISE_STATE_DIR = "$tools\state"
        $env:MISE_NODE_VERIFY = 'true'
        $env:MISE_NODE_GPG_VERIFY = 'true'
        $env:MISE_PYTHON_GITHUB_ATTESTATIONS = 'true'
        foreach ($spec in $needs) {
            & $mise install $spec
            if ($LASTEXITCODE -ne 0) { throw "Could not install $spec" }
            $prefix = & $mise where $spec
            if ($LASTEXITCODE -ne 0 -or !$prefix) { throw "Could not locate $spec" }
            $env:PATH = "$prefix;$prefix\bin;$env:PATH"
        }
        Set-Location -LiteralPath $PSScriptRoot
    }
    $env:FIELDBOOK_PYTHON = Find-FieldbookPython
    if (!$env:FIELDBOOK_PYTHON -or !(Test-FieldbookNode)) { throw 'Node, npm or Python unavailable.' }
    # npm scripts call python3 even on Windows.
    Set-Content -LiteralPath "$tools\bin\python3.cmd" -Encoding Ascii -Value '@"%FIELDBOOK_PYTHON%" %*'
    $env:PATH = "$tools\bin;$env:PATH"
    Invoke-FieldbookNpm ci '--include=dev'
    Invoke-FieldbookNpm run build
    Invoke-FieldbookNpm '--prefix' desktop ci '--include=dev' '--ignore-scripts'
    Invoke-FieldbookNpm '--prefix' desktop run package '--' '--local'
    $target = & node.exe -p 'process.arch'
    $app = Join-Path $PSScriptRoot "release\MLS Fieldbook-win32-$target\MLS Fieldbook.exe"
    Write-Host "Built $app"
    Start-Process -FilePath $app
} finally {
    foreach ($key in $keys) { [Environment]::SetEnvironmentVariable($key, $old[$key], 'Process') }
    Pop-Location
}
