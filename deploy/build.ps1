[CmdletBinding()]
param(
    # Skip the zip archive; the staged folder is still produced.
    [switch]$NoZip
)

$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path -Parent $PSScriptRoot
$serverKit = Join-Path $PSScriptRoot 'server'
$stagingRoot = Join-Path $PSScriptRoot 'staging'
$backend = Join-Path $repoRoot 'backend'
$frontend = Join-Path $repoRoot 'frontend'
$winswSha256 = '77bc980a0ad882ada588d7682ad4281fcdf4a540e6dd599e35d3a28d1f622448'
# deploy\server file -> name inside the release.
$serverFiles = [ordered]@{
    'setup.bat' = 'setup.bat'
    'run.bat' = 'run.bat'
    'service.bat' = 'service.bat'
    'deploy.ps1' = 'deploy.ps1'
    'deploy_tools.py' = 'deploy_tools.py'
    'service.xml' = 'service.xml'
    'web.config' = 'web.config'
    'offline.html' = 'offline.html'
    'README.txt' = 'README.txt'
    'env.server.example' = '.env.example'
    'release.gitignore' = '.gitignore'
    'certs\README.txt' = 'certs\README.txt'
}

function Invoke-Checked {
    param(
        [Parameter(Mandatory = $true)][string]$FilePath,
        [string[]]$Arguments = @(),
        [Parameter(Mandatory = $true)][string]$Failure
    )
    & $FilePath @Arguments
    if ($LASTEXITCODE -ne 0) {
        throw "$Failure (exit code $LASTEXITCODE)."
    }
}

function Get-GitValue {
    param([string[]]$Arguments)
    $previous = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
        $value = & git -C $repoRoot @Arguments 2>$null
        if ($LASTEXITCODE -ne 0) { return $null }
        return $value
    } finally {
        $ErrorActionPreference = $previous
    }
}

foreach ($tool in @('uv', 'npm')) {
    if (-not (Get-Command $tool -ErrorAction SilentlyContinue)) {
        throw "$tool is required on the build machine and was not found on PATH."
    }
}

$versionSource = Get-Content -LiteralPath (Join-Path $backend 'app\version.py') -Raw
if ($versionSource -notmatch 'APP_VERSION\s*=\s*"([^"]+)"') {
    throw 'Could not read APP_VERSION from backend\app\version.py.'
}
$appVersion = $Matches[1]
$shortName = 'andromeda'
foreach ($line in Get-Content -LiteralPath (Join-Path $serverKit 'env.server.example')) {
    if ($line -match '^\s*APP_SHORT_NAME\s*=\s*([a-z][a-z0-9_]*)\s*$') {
        $shortName = $Matches[1]
    }
}
$commit = Get-GitValue @('rev-parse', '--short', 'HEAD')
$dirty = [bool](Get-GitValue @('status', '--porcelain'))
$bundleName = "$shortName-$appVersion"
if ($commit) { $bundleName += "-$commit" }
if ($dirty) {
    $bundleName += '-dirty'
    Write-Warning 'The working tree has uncommitted changes; the bundle is marked -dirty and is not a reproducible release.'
}

# staging\ only ever holds the latest build.
if (Test-Path -LiteralPath $stagingRoot) {
    Remove-Item -LiteralPath $stagingRoot -Recurse -Force
}
$stage = Join-Path $stagingRoot $bundleName
New-Item -ItemType Directory -Path $stage | Out-Null

Write-Host '=== [1/5] Building the frontend ==='
Push-Location $frontend
try {
    # npm ci deletes node_modules, which breaks a running dev server; only use it when missing.
    if (-not (Test-Path -LiteralPath (Join-Path $frontend 'node_modules'))) {
        Invoke-Checked 'npm' @('ci') 'npm ci failed'
    }
    Invoke-Checked 'npm' @('run', 'check:api') 'Generated API types are out of date; run npm run gen:api'
    Invoke-Checked 'npm' @('run', 'build') 'Frontend build failed'
} finally {
    Pop-Location
}

Write-Host '=== [2/5] Staging backend runtime files ==='
& robocopy (Join-Path $backend 'app') (Join-Path $stage 'app') /E /NFL /NDL /NJH /NJS /NP `
    /XD __pycache__ /XF *.pyc *.pyo | Out-Null
if ($LASTEXITCODE -ge 8) { throw "Copying backend\app failed (robocopy $LASTEXITCODE)." }
foreach ($file in @('alembic.ini', 'pyproject.toml')) {
    Copy-Item -LiteralPath (Join-Path $backend $file) -Destination $stage
}

Write-Host '=== [3/5] Copying the built frontend into static\ ==='
& robocopy (Join-Path $frontend 'dist') (Join-Path $stage 'static') /E /NFL /NDL /NJH /NJS /NP | Out-Null
if ($LASTEXITCODE -ge 8) { throw "Copying frontend\dist failed (robocopy $LASTEXITCODE)." }

Write-Host '=== [4/5] Exporting hash-pinned runtime requirements from uv.lock ==='
Push-Location $backend
try {
    # The Oracle and PostgreSQL drivers are always included so a server can switch
    # APP_DATABASE_URL without a rebuild.
    Invoke-Checked 'uv' @(
        'export', '--locked', '--no-dev', '--extra', 'oracle', '--extra', 'postgres', '--no-emit-project',
        '--no-header', '--format', 'requirements.txt', '--quiet', '--output-file', (Join-Path $stage 'requirements.lock.txt')
    ) 'uv export failed; is uv.lock up to date with pyproject.toml?'
} finally {
    Pop-Location
}

Write-Host '=== [5/5] Adding server scripts ==='
foreach ($entry in $serverFiles.GetEnumerator()) {
    $target = Join-Path $stage $entry.Value
    New-Item -ItemType Directory -Path (Split-Path -Parent $target) -Force | Out-Null
    Copy-Item -LiteralPath (Join-Path $serverKit $entry.Key) -Destination $target
}
# WinSW is never downloaded automatically; include it only when an operator supplied it.
$winsw = Join-Path $serverKit 'WinSW-x64.exe'
if (Test-Path -LiteralPath $winsw -PathType Leaf) {
    $hash = (Get-FileHash -LiteralPath $winsw -Algorithm SHA256).Hash.ToLowerInvariant()
    if ($hash -ne $winswSha256) {
        throw 'deploy\server\WinSW-x64.exe does not match the pinned SHA-256; remove or replace it.'
    }
    Copy-Item -LiteralPath $winsw -Destination $stage
} else {
    Write-Warning 'deploy\server\WinSW-x64.exe not found. Blackbox mode works without it; for service mode, put WinSW next to service.bat on the server.'
}

$manifest = [ordered]@{
    name = $shortName
    appVersion = $appVersion
    commit = $commit
    dirty = $dirty
    builtAt = (Get-Date).ToUniversalTime().ToString('o')
}
$manifest | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $stage 'bundle.json') -Encoding ASCII

if (-not $NoZip) {
    $zip = "$stage.zip"
    Compress-Archive -Path (Join-Path $stage '*') -DestinationPath $zip
    Write-Host "Archive: $zip"
}

Write-Host ''
Write-Host "Release ready: $stage"
Write-Host 'Copy it (or extract the zip) to the server, e.g. D:\Apps\myapp, then follow README.txt there:'
Write-Host '  blackbox  setup.bat           (CMD window; later run.bat)'
Write-Host '  service   service.bat install (elevated)'
Write-Host 'For IIS, point the site at that same folder.'
