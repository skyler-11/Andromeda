import json
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path
from xml.etree import ElementTree

import pytest
from sqlalchemy.engine import make_url

REPO_ROOT = Path(__file__).resolve().parents[3]
BACKEND = REPO_ROOT / "backend"
DEPLOY = REPO_ROOT / "deploy"
SERVER_KIT = DEPLOY / "server"
ENGINE = SERVER_KIT / "deploy.ps1"

windows_only = pytest.mark.skipif(
    sys.platform != "win32", reason="The deploy engine requires Windows PowerShell"
)


def run_engine(tmp_path: Path, body: str) -> subprocess.CompletedProcess[str]:
    """Dot-source deploy.ps1 (functions only) and run ``body`` in Windows PowerShell."""
    powershell = shutil.which("powershell.exe")
    if powershell is None:
        pytest.skip("Windows PowerShell is unavailable")
    engine = str(ENGINE).replace("'", "''")
    harness = tmp_path / "harness.ps1"
    # Windows PowerShell 5.1 reads BOM-less scripts as ANSI, so non-ASCII text needs the BOM.
    harness.write_text(f". '{engine}'\n{body}\nexit 0\n", encoding="utf-8-sig")
    return subprocess.run(  # noqa: S603
        [
            powershell,
            "-NoProfile",
            "-NonInteractive",
            "-ExecutionPolicy",
            "Bypass",
            "-File",
            str(harness),
        ],
        capture_output=True,
        text=True,
        timeout=60,
        check=False,
    )


def ps_quote(path: Path) -> str:
    return "'" + str(path).replace("'", "''") + "'"


def test_iis_proxies_every_path_to_the_loopback_app() -> None:
    # Source-controlled deployment template, not untrusted XML input.
    config = ElementTree.parse(SERVER_KIT / "web.config").getroot()  # noqa: S314
    rules = config.findall("./system.webServer/rewrite/rules/rule")

    assert len(rules) == 1
    match = rules[0].find("match")
    action = rules[0].find("action")
    assert match is not None
    assert action is not None
    for path in ("", "admin/users", "assets/app-hash.js", "api/v1/health/ready"):
        assert re.fullmatch(match.attrib["url"], path)
    assert rules[0].find("conditions") is None
    assert action.attrib == {
        "type": "Rewrite",
        "url": "http://127.0.0.1:8000/{R:1}",
        "appendQueryString": "true",
    }


def test_iis_never_serves_folder_files_and_only_hides_private_dot_paths() -> None:
    config = ElementTree.parse(SERVER_KIT / "web.config").getroot()  # noqa: S314
    server = config.find("system.webServer")
    assert server is not None
    static = server.find("staticContent")
    assert static is not None
    assert static.find("clear") is not None
    for name in ("defaultDocument", "directoryBrowse"):
        setting = server.find(name)
        assert setting is not None
        assert setting.attrib["enabled"] == "false"
    verbs = server.find("security/requestFiltering/verbs")
    assert verbs is not None
    assert verbs.attrib["allowUnlisted"] == "false"
    hidden = {
        item.attrib["segment"].lower()
        for item in server.findall("security/requestFiltering/hiddenSegments/add")
    }
    for path in (".env", ".env.example", ".venv/Scripts/python.exe"):
        assert path.split("/")[0] in hidden, path
    # Folder names must stay reachable because the app may own routes with the same segments.
    for path in ("", "admin/users", "api/v1/data", "app", "logs", "assets/app-hash.js"):
        assert not any(segment.lower() in hidden for segment in path.split("/")), path


def test_iis_replaces_only_its_own_502_with_a_self_contained_offline_page() -> None:
    config = ElementTree.parse(SERVER_KIT / "web.config").getroot()  # noqa: S314
    errors = config.find("system.webServer/httpErrors")
    assert errors is not None
    # Replacing other codes, or the existing response, would hide the app's own JSON answers.
    assert "existingResponse" not in errors.attrib
    assert "errorMode" not in errors.attrib
    custom = errors.findall("error")
    assert [(e.attrib["statusCode"], e.attrib.get("responseMode")) for e in custom] == [
        ("502", "File")
    ]
    page = (SERVER_KIT / custom[0].attrib["path"]).read_text(encoding="utf-8")
    assert re.search(r'http-equiv="refresh" content="\d+"', page)
    # Nothing else can be served while the app is down.
    assert "<script" not in page
    assert not re.search(r'(src|href)="(https?:)?//', page)


def test_build_ships_every_server_kit_file() -> None:
    build = (DEPLOY / "build.ps1").read_text(encoding="utf-8")
    listed = re.search(r"\$serverFiles = \[ordered\]@\{(.*?)\n\}", build, re.DOTALL)
    assert listed is not None
    shipped = {
        source.replace("\\", "/") for source in re.findall(r"'([^']+)' = '", listed.group(1))
    }
    kit = {
        path.relative_to(SERVER_KIT).as_posix()
        for path in SERVER_KIT.rglob("*")
        if path.is_file()
        and path.suffix not in {".exe", ".pyc"}
        and (path.parent.name != "certs" or path.name == "README.txt")
    }
    assert shipped == kit


def read_env(path: Path) -> dict[str, str]:
    lines = path.read_text(encoding="utf-8").splitlines()
    return dict(line.split("=", 1) for line in lines if re.match(r"^[A-Z0-9_]+=", line))


def test_server_template_covers_every_setting_with_production_values() -> None:
    server = read_env(SERVER_KIT / "env.server.example")
    development = read_env(REPO_ROOT / "backend" / ".env.example")

    assert set(development) <= set(server)
    assert server["APP_ENVIRONMENT"] == "production"
    assert server["APP_STATIC_DIR"] == "static"
    assert server["AUTH_COOKIE_SECURE"] == "true"
    assert server["APP_TLS_VERIFY"] == "true"
    assert server["APP_PORT"] == "8000"
    # Secrets are generated into secrets/app.env, never shipped in the template.
    assert server["AUTH_SECRET_KEY"] == ""


@windows_only
def test_service_config_is_rendered_from_env_with_escaping(tmp_path: Path) -> None:
    shutil.copy(SERVER_KIT / "service.xml", tmp_path / "service.xml")
    settings = (
        "$s = [pscustomobject]@{ ServiceId = 'hr_portal'; Name = 'R&D <Portal>'; Port = 8123 }"
    )
    result = run_engine(
        tmp_path, f"{settings}\nWrite-ServiceConfig {ps_quote(tmp_path)} $s | Out-Null"
    )
    assert result.returncode == 0, result.stderr

    # Generated by the script under test, not untrusted XML input.
    service = ElementTree.parse(tmp_path / "service" / "hr_portal.xml").getroot()  # noqa: S314
    arguments = service.findtext("arguments", "")
    assert service.findtext("id") == "hr_portal"
    assert service.findtext("name") == "R&D <Portal>"
    assert service.findtext("executable") == r"%BASE%\..\.venv\Scripts\python.exe"
    assert service.findtext("workingdirectory") == r"%BASE%\.."
    assert service.findtext("logpath") == r"%BASE%\..\logs"
    for option in (
        "--host 127.0.0.1",
        "--port 8123",
        "--workers 1",
        "--timeout-graceful-shutdown 30",
    ):
        assert option in arguments
    assert [item.attrib for item in service.findall("onfailure")] == [
        {"action": "restart", "delay": "10 sec"},
        {"action": "restart", "delay": "30 sec"},
        {"action": "none"},
    ]
    assert service.findtext("delayedAutoStart") == "true"


@windows_only
def test_settings_come_from_env_with_example_fallback_and_validation(tmp_path: Path) -> None:
    root = ps_quote(tmp_path)
    show = f'$s = Get-AppSettings {root}; Write-Output "$($s.ServiceId)|$($s.Port)|$($s.HealthUrl)"'
    (tmp_path / ".env.example").write_text("APP_SHORT_NAME=demo\n", encoding="utf-8")
    result = run_engine(tmp_path, show)
    assert result.returncode == 0, result.stderr
    assert result.stdout.strip() == "demo|8000|http://127.0.0.1:8000/api/v1/health"

    (tmp_path / ".env").write_text(
        "APP_SHORT_NAME=hr_portal\nAPP_PORT=8123\nAPP_API_PREFIX=/api/v2/\n", encoding="utf-8"
    )
    result = run_engine(tmp_path, show)
    assert result.returncode == 0, result.stderr
    assert result.stdout.strip() == "hr_portal|8123|http://127.0.0.1:8123/api/v2/health"

    for bad in ("APP_PORT=80", "APP_PORT=eighty", "APP_SHORT_NAME=HR Portal"):
        (tmp_path / ".env").write_text(f"{bad}\n", encoding="utf-8")
        result = run_engine(tmp_path, show)
        assert result.returncode != 0, bad


@windows_only
def test_web_config_port_sync_keeps_operator_edits(tmp_path: Path) -> None:
    original = (SERVER_KIT / "web.config").read_text(encoding="utf-8")
    customized = original.replace("</rules>", "  <!-- operator rule -->\n      </rules>")
    (tmp_path / "web.config").write_text(customized, encoding="utf-8")

    for _ in range(2):
        result = run_engine(tmp_path, f"Sync-WebConfigPort {ps_quote(tmp_path)} 8123")
        assert result.returncode == 0, result.stderr

    synced = (tmp_path / "web.config").read_text(encoding="utf-8")
    assert synced == customized.replace("127.0.0.1:8000/", "127.0.0.1:8123/")


@windows_only
def test_first_setup_keeps_secrets_out_of_env_and_never_replaces_them(tmp_path: Path) -> None:
    shutil.copy(SERVER_KIT / "env.server.example", tmp_path / ".env.example")
    result = run_engine(tmp_path, f"Initialize-Config {ps_quote(tmp_path)}")
    assert result.returncode == 0, result.stderr

    env_file = tmp_path / ".env"
    secrets_file = tmp_path / "secrets" / "app.env"
    assert env_file.read_bytes() == (tmp_path / ".env.example").read_bytes()
    secrets_raw = secrets_file.read_bytes()
    assert not secrets_raw.startswith(b"\xef\xbb\xbf")
    assert len(read_env(secrets_file)["AUTH_SECRET_KEY"]) >= 32
    for folder in ("data", "logs", "certs"):
        assert (tmp_path / folder).is_dir()

    result = run_engine(tmp_path, f"Initialize-Config {ps_quote(tmp_path)}")
    assert result.returncode == 0, result.stderr
    assert secrets_file.read_bytes() == secrets_raw

    # An install whose .env already holds the key keeps it and gets no second key.
    older = tmp_path / "older"
    older.mkdir()
    (older / ".env.example").write_text("AUTH_SECRET_KEY=\n", encoding="utf-8")
    (older / ".env").write_text(f"AUTH_SECRET_KEY={'k' * 40}\n", encoding="utf-8")
    result = run_engine(tmp_path, f"Initialize-Config {ps_quote(older)}")
    assert result.returncode == 0, result.stderr
    assert not (older / "secrets" / "app.env").exists()


@windows_only
def test_engine_reads_database_status_and_pipes_passwords_intact(tmp_path: Path) -> None:
    shutil.copy(SERVER_KIT / "deploy_tools.py", tmp_path / "deploy_tools.py")
    sqlite_url = f"sqlite:///{(tmp_path / 'app.db').as_posix()}"
    oracle = "oracle+oracledb://app_user@db-host:1521/?service_name=APPDB"
    python = ps_quote(Path(sys.executable))
    root = ps_quote(tmp_path)
    body = (
        f"$env:PYTHONPATH = {ps_quote(BACKEND)}\n"
        f"$env:APP_DATABASE_URL = '{sqlite_url}'\n"
        f"Write-Output ('state=' + (Get-DatabaseStatus {root} {python}).state)\n"
        f"$env:APP_DATABASE_URL = '{oracle}'\n"
        "$env:DEPLOY_DB_PASSWORD = 'p@ss é'\n"
        f"$url = Invoke-DeployTool {root} {python} 'url-with-password'\n"
        "Write-Output ('url=' + $url)"
    )
    result = run_engine(tmp_path, body)
    assert result.returncode == 0, result.stdout + result.stderr

    lines = dict(line.split("=", 1) for line in result.stdout.splitlines() if "=" in line)
    assert lines["state"] == "new"
    assert make_url(lines["url"]).password == "p@ss é"


@windows_only
def test_secret_values_survive_env_file_quoting(tmp_path: Path) -> None:
    from dotenv import dotenv_values

    values = [
        "plain",
        "p@ss w#rd $x {y}",
        "it's",
        'mix\'d "q" \\ $x',
        "ünï cødé",
        "ends-with\\",
        "double\\\\slash",
    ]
    (tmp_path / "values.txt").write_text("\n".join(values), encoding="utf-8")
    target = tmp_path / "app.env"
    body = (
        "$i = 0\n"
        f"foreach ($v in Get-Content -LiteralPath {ps_quote(tmp_path / 'values.txt')} "
        "-Encoding UTF8) {\n"
        f'  Set-EnvValue {ps_quote(target)} "K$i" (Format-EnvValue $v); $i++\n'
        "}"
    )
    result = run_engine(tmp_path, body)
    assert result.returncode == 0, result.stdout + result.stderr

    parsed = dotenv_values(target, encoding="utf-8")
    assert [parsed[f"K{i}"] for i in range(len(values))] == values

    # python-dotenv expands ${...} even inside quotes, so such values must be refused.
    refused = run_engine(tmp_path, "Format-EnvValue 'pa`${HOME}ss'")
    assert refused.returncode != 0


@windows_only
def test_blackbox_scripts_refuse_a_folder_installed_as_a_service(tmp_path: Path) -> None:
    check = f"Assert-BlackboxFolder {ps_quote(tmp_path)}"
    result = run_engine(tmp_path, check)
    assert result.returncode == 0, result.stderr

    (tmp_path / "service").mkdir()
    (tmp_path / "service" / "hr_portal.exe").write_bytes(b"")
    result = run_engine(tmp_path, check)
    assert result.returncode != 0
    assert "hr_portal" in result.stderr


def run_tool(
    cwd: Path, *args: str, pythonpath: Path = BACKEND, **env: str
) -> subprocess.CompletedProcess[str]:
    clean = {k: v for k, v in os.environ.items() if not k.startswith(("APP_", "AUTH_"))}
    clean.update(PYTHONPATH=str(pythonpath), PYTHONIOENCODING="utf-8", **env)
    return subprocess.run(  # noqa: S603
        [sys.executable, str(SERVER_KIT / "deploy_tools.py"), *args],
        cwd=cwd,
        env=clean,
        capture_output=True,
        text=True,
        encoding="utf-8",
        timeout=120,
        check=False,
    )


def test_startup_check_separates_config_refusal_from_a_broken_environment(
    tmp_path: Path,
) -> None:
    (tmp_path / "static").mkdir()
    (tmp_path / "static" / "index.html").write_text("<html>frontend</html>", encoding="utf-8")

    result = run_tool(tmp_path, "check", APP_STATIC_DIR="")
    assert result.returncode == 0, result.stdout + result.stderr
    assert "WARNING: APP_STATIC_DIR is unset" in result.stdout
    result = run_tool(tmp_path, "check", APP_STATIC_DIR="static")
    assert result.returncode == 0, result.stdout + result.stderr
    assert "WARNING" not in result.stdout
    assert f"Log file: {tmp_path.resolve() / 'logs'}" in result.stdout
    result = run_tool(tmp_path, "check", APP_STATIC_DIR="static", APP_LOG_DIR="")
    assert result.returncode == 0, result.stdout + result.stderr
    assert "WARNING: APP_LOG_DIR is blank" in result.stdout

    result = run_tool(tmp_path, "check", APP_ENVIRONMENT="production")
    assert result.returncode == 42
    assert "AUTH_SECRET_KEY" in result.stdout

    result = run_tool(
        tmp_path,
        "check",
        APP_ENVIRONMENT="production",
        APP_TLS_VERIFY="false",
        APP_DATABASE_URL="oracle+oracledb://app:hunter2-secret@db:1521/?service_name=APP",
    )
    assert result.returncode == 42
    assert "APP_TLS_VERIFY=false" in result.stdout
    assert "hunter2-secret" not in result.stdout + result.stderr

    result = run_tool(tmp_path, "check", pythonpath=tmp_path)
    assert result.returncode == 43


def test_database_status_drives_creation_migration_and_password_prompt(tmp_path: Path) -> None:
    sqlite_url = f"sqlite:///{(tmp_path / 'app.db').as_posix()}"
    result = run_tool(BACKEND, "database", APP_DATABASE_URL=sqlite_url)
    assert result.returncode == 0, result.stderr
    status = json.loads(result.stdout)
    assert status["state"] == "new"
    assert Path(status["sqlite_path"]) == (tmp_path / "app.db").resolve()

    clean = {k: v for k, v in os.environ.items() if not k.startswith(("APP_", "AUTH_"))}
    migrate = subprocess.run(  # noqa: S603
        [sys.executable, "-m", "alembic", "upgrade", "head"],
        cwd=BACKEND,
        env={**clean, "APP_DATABASE_URL": sqlite_url},
        capture_output=True,
        text=True,
        timeout=120,
        check=False,
    )
    assert migrate.returncode == 0, migrate.stderr
    result = run_tool(BACKEND, "database", APP_DATABASE_URL=sqlite_url)
    assert json.loads(result.stdout)["state"] == "current"

    oracle = "oracle+oracledb://app_user@db-host:1521/?service_name=APPDB"
    result = run_tool(BACKEND, "database", APP_DATABASE_URL=oracle)
    assert result.returncode == 0, result.stderr
    assert json.loads(result.stdout) == {
        "sqlite_path": None,
        "password_missing": True,
        "state": "unknown",
    }

    password = "p@ss:w/rd é"
    result = run_tool(
        BACKEND, "url-with-password", APP_DATABASE_URL=oracle, DEPLOY_DB_PASSWORD=password
    )
    assert result.returncode == 0, result.stderr
    url = make_url(result.stdout.strip())
    assert url.password == password
    assert url.username == "app_user"
    assert url.host == "db-host"
