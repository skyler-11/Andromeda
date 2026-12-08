# Server engine behind setup.bat, run.bat and service.bat. Use those; do not run this directly.
[CmdletBinding()]
param(
    [ValidateSet('Setup', 'Run', 'ServiceInstall', 'ServiceStart', 'ServiceStop', 'ServiceRestart',
        'ServiceStatus', 'ServiceRemove')]
    [string]$Action,
    # Base python.exe (3.12+ x64) used to create .venv. Services need an all-users install.
    [string]$Python,
    # ServiceInstall only: WinSW-x64.exe v2.14.2; defaults to the copy beside service.bat.
    [string]$WinSW,
    [string]$AdminUser = 'admin',
    # Setup only: prepare everything but do not start the app.
    [switch]$NoStart
)

$ErrorActionPreference = 'Stop'
$appRoot = $PSScriptRoot
$defaultPort = 8000
$winswSha256 = '77bc980a0ad882ada588d7682ad4281fcdf4a540e6dd599e35d3a28d1f622448'
$env:PYTHONUNBUFFERED = '1'
$script:stepNumber = 0

function Write-Step {
    param([string]$Text)
    $script:stepNumber++
    Write-Host ''
    Write-Host "=== [$script:stepNumber] $Text ===" -ForegroundColor Cyan
}

function Test-Administrator {
    $identity = [Security.Principal.WindowsIdentity]::GetCurrent()
    $principal = [Security.Principal.WindowsPrincipal]::new($identity)
    return $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
}

function Test-UnderUserProfile {
    param([string]$Path)
    $usersRoot = Join-Path $env:SystemDrive 'Users'
    return $Path.StartsWith("$usersRoot\", [StringComparison]::OrdinalIgnoreCase) -or
        $Path -match '\\WindowsApps\\'
}

function Invoke-Native {
    param(
        [Parameter(Mandatory = $true)][string]$FilePath,
        [string[]]$Arguments = @(),
        [Parameter(Mandatory = $true)][string]$Failure
    )
    # Out-Host shows tool output without leaking it into callers' return values.
    & $FilePath @Arguments | Out-Host
    if ($LASTEXITCODE -ne 0) {
        throw "$Failure (exit code $LASTEXITCODE)."
    }
}

function Invoke-InRoot {
    param([string]$Root, [string]$VenvPython, [string[]]$Arguments, [string]$Failure)
    Push-Location -LiteralPath $Root
    try {
        Invoke-Native $VenvPython $Arguments $Failure
    } finally {
        Pop-Location
    }
}

# Returns stdout lines, or $null if the command fails; never throws on native stderr output.
function Get-NativeOutput {
    param([string]$FilePath, [string[]]$Arguments)
    $previous = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
        $output = & $FilePath @Arguments 2>$null
        if ($LASTEXITCODE -ne 0) { return $null }
        return @($output)
    } catch {
        return $null
    } finally {
        $ErrorActionPreference = $previous
    }
}

function Read-DotEnv {
    param([string]$Path)
    $values = @{}
    if (-not (Test-Path -LiteralPath $Path -PathType Leaf)) { return $values }
    foreach ($line in Get-Content -LiteralPath $Path) {
        if ($line -match '^\s*([^#=\s]+)\s*=\s*(.*?)\s*$') {
            $values[$Matches[1]] = $Matches[2].Trim([char[]]@(34, 39))
        }
    }
    return $values
}

# The app reads .env, then secrets\app.env (which wins); deployment decisions use the same view.
function Read-AppConfig {
    param([string]$Root)
    $source = Join-Path $Root '.env'
    if (-not (Test-Path -LiteralPath $source -PathType Leaf)) { $source = Join-Path $Root '.env.example' }
    $values = Read-DotEnv $source
    $overlay = Read-DotEnv (Join-Path $Root 'secrets\app.env')
    foreach ($key in $overlay.Keys) { $values[$key] = $overlay[$key] }
    return $values
}

# Reads the deployment identity from .env (or .env.example before the first setup).
function Get-AppSettings {
    param([string]$Root)
    $values = Read-AppConfig $Root
    $port = $defaultPort
    if ($values['APP_PORT']) {
        $parsed = 0
        if (-not [int]::TryParse($values['APP_PORT'], [ref]$parsed) -or $parsed -lt 1024 -or $parsed -gt 65535) {
            throw "APP_PORT in .env must be a number from 1024 to 65535 (found '$($values['APP_PORT'])')."
        }
        $port = $parsed
    }
    $serviceId = if ($values['APP_SHORT_NAME']) { $values['APP_SHORT_NAME'] } else { 'andromeda' }
    if ($serviceId -cnotmatch '^[a-z][a-z0-9_]{0,30}$') {
        throw "APP_SHORT_NAME must start with a lowercase letter and use only a-z, 0-9 and _, up to 31 characters (found '$serviceId')."
    }
    $apiPrefix = if ($values['APP_API_PREFIX']) { $values['APP_API_PREFIX'].TrimEnd('/') } else { '/api/v1' }
    return [pscustomobject]@{
        Port = $port
        ServiceId = $serviceId
        Name = if ($values['APP_NAME']) { $values['APP_NAME'] } else { $serviceId }
        HealthUrl = "http://127.0.0.1:$port$apiPrefix/health"
    }
}

function Get-PythonInfo {
    param([string]$FilePath, [string[]]$Prefix = @())
    # No double quotes: Windows PowerShell 5.1 strips them from native command arguments.
    $probe = 'import struct, sys; print(sys._base_executable); print(''%d.%d'' % sys.version_info[:2]); print(struct.calcsize(''P'') * 8)'
    $lines = Get-NativeOutput $FilePath ($Prefix + @('-c', $probe))
    if (-not $lines -or $lines.Count -lt 3) { return $null }
    return [pscustomobject]@{
        Executable = $lines[0].Trim()
        Version = [version]$lines[1].Trim()
        Bits = [int]$lines[2].Trim()
    }
}

function Resolve-BasePython {
    param([bool]$RequireAllUsers)
    $candidates = @()
    if ($Python) {
        if (-not (Test-Path -LiteralPath $Python -PathType Leaf)) {
            throw "Python executable not found: $Python"
        }
        $candidates += , @($Python)
    } else {
        $candidates += , @('py', '-3')
        $candidates += , @('python')
    }
    foreach ($candidate in $candidates) {
        $exe = $candidate[0]
        if (-not (Get-Command $exe -ErrorAction SilentlyContinue)) { continue }
        $prefix = @($candidate | Select-Object -Skip 1)
        $info = Get-PythonInfo $exe $prefix
        if (-not $info) { continue }
        if ($info.Version -lt [version]'3.12' -or $info.Bits -ne 64) {
            Write-Warning "Skipping $($info.Executable): Python $($info.Version) $($info.Bits)-bit; 3.12+ x64 is required."
            continue
        }
        if ($RequireAllUsers -and (Test-UnderUserProfile $info.Executable)) {
            throw "Python at $($info.Executable) is installed for one user; the service account cannot use it. Install Python 3.12+ x64 for all users and re-run with --python ""<path>\python.exe""."
        }
        return $info.Executable
    }
    throw 'Python 3.12+ x64 was not found. Install it (for a service: "Install for all users"), then re-run, or pass --python "<path>\python.exe".'
}

function New-Secret {
    $bytes = New-Object byte[] 48
    $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
    try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
    return [Convert]::ToBase64String($bytes).TrimEnd('=').Replace('+', '-').Replace('/', '_')
}

# Restricts a file or folder to SYSTEM, Administrators and the installing user (+ service read).
function Protect-Private {
    param([string]$Path, [string]$ServiceAccount)
    $inherit = if (Test-Path -LiteralPath $Path -PathType Container) { '(OI)(CI)' } else { '' }
    $currentUser = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
    $grants = @("*S-1-5-18:${inherit}(F)", "*S-1-5-32-544:${inherit}(F)", "*${currentUser}:${inherit}(F)")
    if ($ServiceAccount) { $grants += "${ServiceAccount}:${inherit}(RX)" }
    $icacls = "$env:SystemRoot\System32\icacls.exe"
    & $icacls $Path /inheritance:r /Q | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "Could not restrict permissions on $Path." }
    & $icacls (@($Path, '/grant:r') + $grants + @('/Q')) | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "Could not restrict permissions on $Path." }
}

# Sets KEY=value in an env file, replacing an existing line or appending one (UTF-8, no BOM).
function Set-EnvValue {
    param([string]$Path, [string]$Key, [string]$Value)
    $lines = New-Object System.Collections.Generic.List[string]
    $found = $false
    if (Test-Path -LiteralPath $Path -PathType Leaf) {
        foreach ($line in [IO.File]::ReadAllLines($Path)) {
            if ($line -match "^\s*$([regex]::Escape($Key))\s*=") {
                if (-not $found) { $lines.Add("$Key=$Value") }
                $found = $true
            } else {
                $lines.Add($line)
            }
        }
    }
    if (-not $found) { $lines.Add("$Key=$Value") }
    # Without a BOM: a BOM would corrupt the first setting name.
    [IO.File]::WriteAllLines($Path, $lines, (New-Object Text.UTF8Encoding $false))
}

function Get-SecretsFile {
    param([string]$Root)
    $folder = Join-Path $Root 'secrets'
    if (-not (Test-Path -LiteralPath $folder -PathType Container)) {
        New-Item -ItemType Directory -Path $folder | Out-Null
        Protect-Private $folder
    }
    return (Join-Path $folder 'app.env')
}

# Quotes a value for an env file so python-dotenv (as used by the app) reads it back unchanged.
# python-dotenv expands ${...} even inside quotes, so values containing it are refused.
function Format-EnvValue {
    param([string]$Value)
    if ($Value.Contains('${')) {
        throw 'This value contains "${", which .env files cannot store safely. Use a different password, or ask an administrator to set it as an environment variable.'
    }
    # Double quotes with escaped \ and ": python-dotenv also unescapes \ inside single quotes.
    return '"' + $Value.Replace('\', '\\').Replace('"', '\"') + '"'
}

# DIANA-style: the SMTP password is asked for once and kept in secrets\app.env.
function Request-SmtpPassword {
    param([string]$Root)
    Write-Host 'The email module logs in to the SMTP relay. The password is stored in secrets\app.env, not .env.'
    $secure = Read-Host 'SMTP password' -AsSecureString
    $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
    try {
        $plain = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
        if (-not $plain) { throw 'No SMTP password was entered; nothing was changed.' }
        Set-EnvValue (Get-SecretsFile $Root) 'EMAIL_SMTP_PASSWORD' (Format-EnvValue $plain)
    } finally {
        [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
    }
    Write-Host 'Stored EMAIL_SMTP_PASSWORD in secrets\app.env.'
}

function Initialize-Config {
    param([string]$Root)
    $envPath = Join-Path $Root '.env'
    New-Item -ItemType Directory -Path (Join-Path $Root 'data'), (Join-Path $Root 'logs'), (Join-Path $Root 'certs') -Force | Out-Null
    if (Test-Path -LiteralPath $envPath -PathType Leaf) {
        Write-Host 'Keeping the existing .env.'
    } else {
        Copy-Item -LiteralPath (Join-Path $Root '.env.example') -Destination $envPath
        Protect-Private $envPath
        Write-Host 'Created .env from .env.example (production settings, SQLite in data\). Review it before using a real database.'
    }
    if ((Read-AppConfig $Root)['AUTH_SECRET_KEY']) {
        Write-Host 'AUTH_SECRET_KEY is already set (not changed).'
    } else {
        Set-EnvValue (Get-SecretsFile $Root) 'AUTH_SECRET_KEY' (New-Secret)
        Write-Host 'Generated AUTH_SECRET_KEY in secrets\app.env. Never share the secrets folder.'
    }
    $config = Read-AppConfig $Root
    $modules = @("$($config['APP_MODULES'])".Split(',') | ForEach-Object { $_.Trim() })
    if ($modules -contains 'email' -and $config['EMAIL_SMTP_USERNAME'] -and -not $config['EMAIL_SMTP_PASSWORD']) {
        Request-SmtpPassword $Root
    }
}

function Initialize-Venv {
    param([string]$Root, [bool]$RequireAllUsers, [bool]$Rebuild = $false)
    $venv = Join-Path $Root '.venv'
    $venvPython = Join-Path $venv 'Scripts\python.exe'
    $marker = Join-Path $venv '.deploy-requirements.sha256'
    $requirements = Join-Path $Root 'requirements.lock.txt'
    $rebuild = $Rebuild

    if ($rebuild) {
        Write-Warning 'Rebuilding the virtual environment because a dependency failed to import.'
    } elseif (Test-Path -LiteralPath $venvPython -PathType Leaf) {
        $info = Get-PythonInfo $venvPython
        if (-not $info) {
            Write-Warning 'The existing virtual environment is broken; rebuilding it.'
            $rebuild = $true
        } elseif ($Python -and -not [string]::Equals(
                [IO.Path]::GetFullPath($info.Executable), [IO.Path]::GetFullPath($Python),
                [StringComparison]::OrdinalIgnoreCase)) {
            Write-Host "Rebuilding the virtual environment with $Python."
            $rebuild = $true
        } elseif ($RequireAllUsers -and (Test-UnderUserProfile $info.Executable)) {
            throw "The existing .venv uses per-user Python ($($info.Executable)), which the service account cannot run. Re-run with --python ""<all-users python.exe>"" to rebuild it."
        }
    } else {
        $rebuild = $true
    }

    if ($rebuild) {
        $basePython = Resolve-BasePython $RequireAllUsers
        if (Test-Path -LiteralPath $venv) { Remove-Item -LiteralPath $venv -Recurse -Force }
        Write-Host "Creating .venv with $basePython"
        Invoke-Native $basePython @('-m', 'venv', $venv) 'Creating the virtual environment failed'
    }

    $wanted = (Get-FileHash -LiteralPath $requirements -Algorithm SHA256).Hash
    $installed = if (Test-Path -LiteralPath $marker) { (Get-Content -LiteralPath $marker -Raw).Trim() } else { '' }
    if ($installed -eq $wanted) {
        Write-Host 'Dependencies already match requirements.lock.txt.'
        return $venvPython
    }
    Write-Host 'Installing pinned dependencies (needs access to PyPI or your configured pip index)...'
    Invoke-Native $venvPython @(
        '-m', 'pip', 'install', '--disable-pip-version-check', '--no-input',
        '--require-hashes', '-r', $requirements
    ) 'Dependency installation failed; check network/proxy access to the package index'
    Set-Content -LiteralPath $marker -Value $wanted -Encoding ASCII
    return $venvPython
}

# deploy_tools.py check: 0 ok, 42 configuration refused, 43 broken virtual environment.
function Test-AppStarts {
    param([string]$Root, [string]$VenvPython)
    Push-Location -LiteralPath $Root
    try {
        & $VenvPython (Join-Path $Root 'deploy_tools.py') check | Out-Host
        return $LASTEXITCODE
    } finally {
        Pop-Location
    }
}

# Runs deploy_tools.py and returns its last stdout line; its stderr is shown to the operator.
function Invoke-DeployTool {
    param([string]$Root, [string]$VenvPython, [string]$Command)
    Push-Location -LiteralPath $Root
    try {
        # @() keeps a single output line an array, so [-1] is a line, not a character.
        $output = @(& $VenvPython (Join-Path $Root 'deploy_tools.py') $Command)
        if ($LASTEXITCODE -ne 0 -or -not $output) {
            throw "Could not read the database settings or status ($Command); see the message above and check APP_DATABASE_URL."
        }
        return $output[-1]
    } finally {
        Pop-Location
    }
}

# DIANA-style: a server database password is asked for once and kept in secrets\app.env.
function Request-DatabasePassword {
    param([string]$Root, [string]$VenvPython)
    Write-Host 'APP_DATABASE_URL has a user but no password. It is stored in secrets\app.env, not .env.'
    $secure = Read-Host 'Database password' -AsSecureString
    $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
    try {
        $env:DEPLOY_DB_PASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
        if (-not $env:DEPLOY_DB_PASSWORD) { throw 'No database password was entered; nothing was changed.' }
        $url = Invoke-DeployTool $Root $VenvPython 'url-with-password'
    } finally {
        [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
        Remove-Item Env:DEPLOY_DB_PASSWORD -ErrorAction SilentlyContinue
    }
    Set-EnvValue (Get-SecretsFile $Root) 'APP_DATABASE_URL' $url
    Write-Host 'Stored the database URL with its password in secrets\app.env.'
}

function Get-DatabaseStatus {
    param([string]$Root, [string]$VenvPython)
    return (Invoke-DeployTool $Root $VenvPython 'database') | ConvertFrom-Json
}

function Backup-SqliteDatabase {
    param([string]$DatabasePath, [string]$Root)
    $backups = Join-Path $Root 'data\backups'
    New-Item -ItemType Directory -Path $backups -Force | Out-Null
    $stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
    $name = [IO.Path]::GetFileNameWithoutExtension($DatabasePath)
    foreach ($suffix in @('', '-wal', '-shm')) {
        $source = "$DatabasePath$suffix"
        if (Test-Path -LiteralPath $source -PathType Leaf) {
            Copy-Item -LiteralPath $source -Destination (Join-Path $backups "$name-$stamp.db$suffix")
        }
    }
    Write-Host "Database backed up to $backups\$name-$stamp.db"
}

function Update-Database {
    param([string]$Root, [string]$VenvPython)
    $status = Get-DatabaseStatus $Root $VenvPython
    if ($status.password_missing) {
        Request-DatabasePassword $Root $VenvPython
        $status = Get-DatabaseStatus $Root $VenvPython
    }
    if ($status.state -eq 'current') {
        Write-Host 'Database is up to date.'
        return
    }
    if ($status.state -notin @('new', 'pending')) { throw "Unexpected database state '$($status.state)'." }
    if ($status.sqlite_path -and (Test-Path -LiteralPath $status.sqlite_path -PathType Leaf)) {
        Backup-SqliteDatabase $status.sqlite_path $Root
    } elseif ($status.state -eq 'pending') {
        Write-Warning 'This release has database migrations, and this database is not SQLite.'
        if ((Read-Host 'Back it up with its approved procedure first. Type MIGRATE to continue') -cne 'MIGRATE') {
            throw 'Stopped before migrating; no database changes were made.'
        }
    } else {
        Write-Host 'Creating the database tables.'
    }
    Invoke-InRoot $Root $VenvPython @('-m', 'alembic', 'upgrade', 'head') 'Database migration failed'
}

function Initialize-Admin {
    param([string]$Root, [string]$VenvPython)
    Push-Location -LiteralPath $Root
    try {
        for ($attempt = 1; $attempt -le 3; $attempt++) {
            & $VenvPython -m app.manage create-superadmin --username $AdminUser --if-no-users | Out-Host
            if ($LASTEXITCODE -eq 0) { return }
            if ($LASTEXITCODE -ne 2) { throw "Creating the first administrator failed (exit code $LASTEXITCODE)." }
            Write-Warning 'Try again.'
        }
        throw 'The first administrator was not created. Re-run to try again.'
    } finally {
        Pop-Location
    }
}

function Sync-WebConfigPort {
    param([string]$Root, [int]$Port)
    $path = Join-Path $Root 'web.config'
    if (-not (Test-Path -LiteralPath $path -PathType Leaf)) {
        Write-Warning 'web.config is missing from this folder, so IIS cannot proxy to the app. Copy it from the release.'
        return
    }
    $text = [IO.File]::ReadAllText($path)
    $updated = [regex]::Replace($text, 'http://127\.0\.0\.1:\d+/', "http://127.0.0.1:$Port/")
    if ($updated -cne $text) {
        [IO.File]::WriteAllText($path, $updated, (New-Object Text.UTF8Encoding $false))
        Write-Host "web.config now proxies to port $Port."
    }
}

# Shared by blackbox and service mode; safe to repeat, which is how updates are applied.
function Invoke-Prepare {
    param([string]$Root, [bool]$ForService)
    Write-Step 'Preparing .env, secrets and data folders'
    Initialize-Config $Root
    $settings = Get-AppSettings $Root
    Write-Step 'Preparing the Python environment'
    $venvPython = Initialize-Venv $Root $ForService
    Write-Step 'Checking configuration'
    $check = Test-AppStarts $Root $venvPython
    if ($check -eq 43) {
        $venvPython = Initialize-Venv $Root $ForService $true
        $check = Test-AppStarts $Root $venvPython
    }
    if ($check -eq 42) {
        throw 'The configuration was refused (see above). Fix .env or secrets\app.env and re-run; .venv is fine.'
    }
    if ($check -ne 0) {
        throw "The app still does not start (exit code $check) after rebuilding .venv; read the error above."
    }
    Write-Step 'Updating the database'
    Update-Database $Root $venvPython
    Write-Step 'Ensuring a first administrator exists'
    Initialize-Admin $Root $venvPython
    Sync-WebConfigPort $Root $settings.Port
    return $venvPython
}

function Test-PortInUse {
    param([int]$Port)
    return [bool](Get-NetTCPConnection -State Listen -LocalPort $Port -ErrorAction SilentlyContinue)
}

function Test-Healthy {
    param([string]$HealthUrl)
    try {
        foreach ($probe in @('live', 'ready')) {
            $response = Invoke-WebRequest -Uri "$HealthUrl/$probe" -UseBasicParsing -TimeoutSec 3
            if ($response.StatusCode -ne 200) { return $false }
        }
        return $true
    } catch {
        return $false
    }
}

function Wait-Healthy {
    param([string]$HealthUrl, [int]$Seconds = 90)
    $deadline = (Get-Date).AddSeconds($Seconds)
    while ((Get-Date) -lt $deadline) {
        if (Test-Healthy $HealthUrl) { return }
        Start-Sleep -Seconds 2
    }
    throw "Health checks at $HealthUrl did not pass within $Seconds seconds."
}

function Show-Release {
    param([string]$Root)
    $manifestPath = Join-Path $Root 'bundle.json'
    if (Test-Path -LiteralPath $manifestPath) {
        $manifest = Get-Content -LiteralPath $manifestPath -Raw | ConvertFrom-Json
        Write-Host "Release: $($manifest.name) $($manifest.appVersion) ($($manifest.commit)$(if ($manifest.dirty) { ', dirty' }))"
    }
}

# --- Blackbox mode (foreground CMD window) -----------------------------------------------

function Assert-BlackboxFolder {
    param([string]$Root)
    $id = Get-InstalledServiceId $Root
    if ($id) {
        throw "This folder is installed as the $id Windows service. Use service.bat start/stop/status, or service.bat remove to go back to setup.bat/run.bat."
    }
}

function Start-Foreground {
    param([string]$Root, [string]$VenvPython)
    $settings = Get-AppSettings $Root
    Sync-WebConfigPort $Root $settings.Port
    if (Test-PortInUse $settings.Port) {
        throw "Port $($settings.Port) is already in use. Close the other window or process using it, or set a different APP_PORT in .env."
    }
    Write-Step "Running on http://127.0.0.1:$($settings.Port)/ (Ctrl+C to stop)"
    Write-Host "Open http://127.0.0.1:$($settings.Port)/ on this server. Keep this window open while you test."
    Write-Host "For IIS, point the site's physical path to $Root."
    Push-Location -LiteralPath $Root
    try {
        # Same drain as the service: on Ctrl+C, requests in progress get up to 30 s to finish.
        & $VenvPython -m uvicorn app.main:create_app --factory --host 127.0.0.1 --port $settings.Port --workers 1 --timeout-graceful-shutdown 30
    } finally {
        Pop-Location
    }
}

function Invoke-Setup {
    $root = $appRoot
    Assert-BlackboxFolder $root
    $port = (Get-AppSettings $root).Port
    if (Test-PortInUse $port) {
        throw "Port $port is already in use. Close the window or process that is serving the app, then re-run setup.bat."
    }
    $venvPython = Invoke-Prepare $root $false
    if ($NoStart) {
        Write-Host ''
        Write-Host 'Setup complete. Start the app with run.bat.' -ForegroundColor Green
        return
    }
    Start-Foreground $root $venvPython
}

function Invoke-Run {
    $root = $appRoot
    Assert-BlackboxFolder $root
    $venvPython = Join-Path $root '.venv\Scripts\python.exe'
    if (-not (Test-Path -LiteralPath (Join-Path $root '.env')) -or -not (Test-Path -LiteralPath $venvPython)) {
        throw 'This folder is not set up yet. Run setup.bat first.'
    }
    Start-Foreground $root $venvPython
}

# --- Service mode (WinSW) ----------------------------------------------------------------

function Get-InstalledServiceId {
    param([string]$Root)
    $wrappers = @(Get-ChildItem -LiteralPath (Join-Path $Root 'service') -Filter '*.exe' -File -ErrorAction SilentlyContinue)
    if ($wrappers.Count -gt 1) { throw "More than one service wrapper is in $Root\service; leave only the installed one." }
    if ($wrappers.Count -eq 0) { return $null }
    return $wrappers[0].BaseName
}

function Get-ServiceRecord {
    param([string]$Id, [string]$Root)
    $service = Get-CimInstance -ClassName Win32_Service -Filter "Name='$Id'" -ErrorAction SilentlyContinue
    if (-not $service) { return $null }
    $expected = Join-Path $Root "service\$Id.exe"
    if (-not [string]::Equals($service.PathName.Trim().Trim('"'), $expected, [StringComparison]::OrdinalIgnoreCase)) {
        throw "A service named $Id is already registered from $($service.PathName). Remove that installation first, or give this app a different APP_SHORT_NAME."
    }
    return $service
}

function Get-RequiredService {
    param([string]$Root)
    $id = Get-InstalledServiceId $Root
    $service = if ($id) { Get-ServiceRecord $id $Root } else { $null }
    if (-not $service) { throw 'No Windows service is installed from this folder. Run service.bat install first.' }
    return $service
}

function Assert-ServiceHost {
    param([string]$Root)
    if (-not (Test-Administrator)) {
        throw 'Run service.bat from an elevated command prompt (Run as administrator).'
    }
    if ($Root.StartsWith('\\') -or (Test-UnderUserProfile $Root)) {
        throw "Use a permanent local folder such as D:\Apps\<app> for a service, not a network or user-profile path (current: $Root)."
    }
}

function Resolve-WinSW {
    param([string]$Root)
    $path = if ($WinSW) { $WinSW } else { Join-Path $Root 'WinSW-x64.exe' }
    if (-not (Test-Path -LiteralPath $path -PathType Leaf)) {
        throw 'WinSW-x64.exe v2.14.2 is missing. Download it from https://github.com/winsw/winsw/releases/tag/v2.14.2, put it next to service.bat (or pass --winsw "<path>"), and re-run.'
    }
    $hash = (Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash.ToLowerInvariant()
    if ($hash -ne $winswSha256) {
        throw "$path is not the pinned WinSW v2.14.2 x64 release (SHA-256 mismatch). Do not install an unverified wrapper."
    }
    return (Resolve-Path -LiteralPath $path).Path
}

function Write-ServiceConfig {
    param([string]$Root, $Settings)
    $text = [IO.File]::ReadAllText((Join-Path $Root 'service.xml'))
    $text = $text.Replace('{{SERVICE_ID}}', $Settings.ServiceId).
        Replace('{{SERVICE_NAME}}', [Security.SecurityElement]::Escape([string]$Settings.Name)).
        Replace('{{PORT}}', [string]$Settings.Port)
    $folder = Join-Path $Root 'service'
    New-Item -ItemType Directory -Path $folder -Force | Out-Null
    $path = Join-Path $folder "$($Settings.ServiceId).xml"
    [IO.File]::WriteAllText($path, $text, (New-Object Text.UTF8Encoding $false))
    return $path
}

function Grant-ServiceAccess {
    param([string]$Root, [string]$Account)
    $icacls = "$env:SystemRoot\System32\icacls.exe"
    # Inheritable grants reach files that later releases copy into these folders.
    Invoke-Native $icacls @($Root, '/grant', "${Account}:(OI)(CI)(RX)", '/Q') 'Granting read access failed'
    foreach ($folder in @('data', 'logs')) {
        Invoke-Native $icacls @((Join-Path $Root $folder), '/grant', "${Account}:(OI)(CI)(M)", '/Q') "Granting write access to $folder failed"
    }
    Protect-Private (Join-Path $Root '.env') $Account
    $secrets = Join-Path $Root 'secrets'
    if (Test-Path -LiteralPath $secrets -PathType Container) { Protect-Private $secrets $Account }
}

function Start-AppService {
    param([string]$Id, $Settings)
    Start-Service -Name $Id
    try {
        Wait-Healthy $Settings.HealthUrl
    } catch {
        $failure = $_.Exception.Message
        Stop-Service -Name $Id -ErrorAction SilentlyContinue
        throw "$Id did not become healthy and was stopped. $failure Check logs\$Id*.log."
    }
    Write-Host ''
    Write-Host "$Id is running and healthy on http://127.0.0.1:$($Settings.Port)/" -ForegroundColor Green
}

function Invoke-ServiceInstall {
    $root = $appRoot
    Assert-ServiceHost $root
    $settings = Get-AppSettings $root
    $installedId = Get-InstalledServiceId $root
    if ($installedId -and (Get-ServiceRecord $installedId $root)) {
        throw "$installedId is already installed from this folder. Use service.bat start, or service.bat remove first."
    }
    if (Get-ServiceRecord $settings.ServiceId $root) {
        throw "$($settings.ServiceId) is registered from this folder but its wrapper is missing. Run sc.exe delete $($settings.ServiceId) and install again."
    }
    $winsw = Resolve-WinSW $root
    if (Test-PortInUse $settings.Port) {
        throw "Port $($settings.Port) is in use. Close any setup.bat or run.bat window that is serving the app, then re-run."
    }

    Invoke-Prepare $root $true | Out-Null
    $settings = Get-AppSettings $root
    $id = $settings.ServiceId
    $account = "NT SERVICE\$id"

    Write-Step "Installing the $id Windows service"
    $wrapper = Join-Path $root "service\$id.exe"
    Write-ServiceConfig $root $settings | Out-Null
    Copy-Item -LiteralPath $winsw -Destination $wrapper -Force
    Invoke-Native $wrapper @('install') 'WinSW could not install the service'
    # --% keeps the empty password argument that Windows PowerShell 5.1 would otherwise drop.
    $env:DEPLOY_SERVICE_ID = $id
    & "$env:SystemRoot\System32\sc.exe" --% config %DEPLOY_SERVICE_ID% obj= "NT SERVICE\%DEPLOY_SERVICE_ID%" password= ""
    if ($LASTEXITCODE -ne 0) { throw "Could not set the service account to $account (sc.exe exit code $LASTEXITCODE)." }
    Grant-ServiceAccess $root $account
    Write-Host "Installed $id (account $account, automatic delayed start, logs in $root\logs)."

    Write-Host 'Starting connects to the configured database and serves the app on this server.'
    if ((Read-Host 'Type START to start the service now') -cne 'START') {
        Write-Host 'Not started. Run service.bat start when ready.'
        return
    }
    Start-AppService $id $settings
    Write-Host "For IIS, point the site's physical path to $root."
}

function Invoke-ServiceStart {
    $root = $appRoot
    Assert-ServiceHost $root
    $service = Get-RequiredService $root
    $id = $service.Name
    $settings = Get-AppSettings $root
    if ($service.State -eq 'Running') {
        Write-Host "$id is already running. Use service.bat restart to apply a new release."
        return
    }
    if ($settings.ServiceId -ne $id) {
        throw "APP_SHORT_NAME in .env is '$($settings.ServiceId)' but the installed service is '$id'. Restore APP_SHORT_NAME, or run service.bat remove and install again."
    }
    if (Test-PortInUse $settings.Port) {
        throw "Port $($settings.Port) is in use. Close any setup.bat or run.bat window that is serving the app, then re-run."
    }
    Invoke-Prepare $root $true | Out-Null
    $settings = Get-AppSettings $root
    Write-ServiceConfig $root $settings | Out-Null
    Write-Step "Starting $id"
    Start-AppService $id $settings
}

function Invoke-ServiceStop {
    $root = $appRoot
    Assert-ServiceHost $root
    $service = Get-RequiredService $root
    if ($service.State -eq 'Stopped') {
        Write-Host "$($service.Name) is already stopped."
        return
    }
    Stop-Service -Name $service.Name
    (Get-Service -Name $service.Name).WaitForStatus('Stopped', [TimeSpan]::FromSeconds(70))
    Write-Host "$($service.Name) stopped."
}

function Invoke-ServiceStatus {
    $root = $appRoot
    $settings = Get-AppSettings $root
    $id = Get-InstalledServiceId $root
    $service = if ($id) { Get-ServiceRecord $id $root } else { $null }
    if (-not $service) {
        Write-Host 'No Windows service is installed from this folder (blackbox mode uses setup.bat/run.bat).'
    } else {
        Write-Host "Service : $($service.Name) ($($service.DisplayName))"
        Write-Host "State   : $($service.State), start mode $($service.StartMode)"
        Write-Host "Account : $($service.StartName)"
    }
    $health = if (Test-Healthy $settings.HealthUrl) { 'healthy' } else { 'not responding' }
    Write-Host "App     : http://127.0.0.1:$($settings.Port)/ is $health"
}

function Invoke-ServiceRemove {
    $root = $appRoot
    Assert-ServiceHost $root
    $service = Get-RequiredService $root
    $id = $service.Name
    if ((Read-Host "Type REMOVE to uninstall the $id service (files, .env and data are kept)") -cne 'REMOVE') {
        throw 'Removal cancelled; nothing was changed.'
    }
    $wrapper = Join-Path $root "service\$id.exe"
    if ($service.State -ne 'Stopped') {
        Stop-Service -Name $id
        (Get-Service -Name $id).WaitForStatus('Stopped', [TimeSpan]::FromSeconds(70))
    }
    Invoke-Native $wrapper @('uninstall') 'WinSW could not uninstall the service'
    Remove-Item -LiteralPath $wrapper, (Join-Path $root "service\$id.xml") -Force -ErrorAction SilentlyContinue
    Write-Host "$id removed. .env, data, logs and .venv were kept; setup.bat and run.bat work again." -ForegroundColor Green
}

# Dot-sourcing (used by tests) loads the functions only.
if ($MyInvocation.InvocationName -eq '.') { return }
if (-not $Action) {
    Write-Host 'Use setup.bat, run.bat or service.bat in this folder.'
    exit 2
}

$transcript = $null
if ($Action -notin @('Run', 'ServiceStatus')) {
    $logs = Join-Path $appRoot 'logs'
    New-Item -ItemType Directory -Path $logs -Force | Out-Null
    $transcript = Join-Path $logs ('deploy-{0}-{1}.log' -f $Action.ToLowerInvariant(), (Get-Date -Format 'yyyyMMdd-HHmmss'))
    Start-Transcript -LiteralPath $transcript | Out-Null
}
$exitCode = 0
try {
    Show-Release $appRoot
    switch ($Action) {
        'Setup' { Invoke-Setup }
        'Run' { Invoke-Run }
        'ServiceInstall' { Invoke-ServiceInstall }
        'ServiceStart' { Invoke-ServiceStart }
        'ServiceStop' { Invoke-ServiceStop }
        'ServiceRestart' { Invoke-ServiceStop; Invoke-ServiceStart }
        'ServiceStatus' { Invoke-ServiceStatus }
        'ServiceRemove' { Invoke-ServiceRemove }
    }
} catch {
    Write-Host ''
    Write-Host "[STOPPED] $($_.Exception.Message)" -ForegroundColor Red
    if ($transcript) { Write-Host "Log: $transcript" }
    $exitCode = 1
} finally {
    if ($transcript) { Stop-Transcript | Out-Null }
}
exit $exitCode
