"""Oracle thick mode: find Oracle Instant Client and initialize python-oracledb once per process.

Thin mode, the default, needs no client. Thick mode is process-wide and must be initialized
before the first connection, so `Database` calls `init_thick_mode` while building the engine.
"""

import os
import sys
from pathlib import Path

from app.platform.constants import DatabaseErrors, LogEvents
from app.platform.logging import get_logger


def _client_library() -> str:
    if sys.platform == "win32":
        return "oci.dll"
    if sys.platform == "darwin":
        return "libclntsh.dylib"
    return "libclntsh.so"


def candidate_dirs(explicit: Path | None) -> list[Path]:
    candidates: list[Path] = []
    if explicit is not None:
        candidates.append(explicit)
    oracle_home = os.environ.get("ORACLE_HOME")
    if oracle_home:
        home = Path(oracle_home)
        candidates += [home, home / "bin", home / "lib"]
    candidates += [Path(entry) for entry in os.environ.get("PATH", "").split(os.pathsep) if entry]
    unique: list[Path] = []
    for path in candidates:
        if path not in unique:
            unique.append(path)
    return unique


def find_client_dir(explicit: Path | None) -> Path | None:
    library = _client_library()
    for path in candidate_dirs(explicit):
        if (path / library).is_file():
            return path
    return None


def init_thick_mode(explicit: Path | None) -> None:
    import oracledb

    if not oracledb.is_thin_mode():
        return
    if sys.platform.startswith("linux") and explicit is None:
        # On Linux the client must be on the system library path (ldconfig or
        # LD_LIBRARY_PATH) before the process starts; oracledb names what is missing.
        oracledb.init_oracle_client()
        get_logger().info(LogEvents.ORACLE_THICK_MODE, client_dir=None)
        return
    client_dir = find_client_dir(explicit)
    if client_dir is None:
        searched = ", ".join(str(path) for path in candidate_dirs(explicit)) or "nothing"
        raise RuntimeError(DatabaseErrors.NO_ORACLE_CLIENT.format(searched=searched))
    oracledb.init_oracle_client(lib_dir=str(client_dir))
    get_logger().info(LogEvents.ORACLE_THICK_MODE, client_dir=str(client_dir))
