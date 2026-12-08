"""Settings sources and outbound TLS trust used by the Windows deploy (secrets/, certs/)."""

from pathlib import Path

import pytest
from pydantic import ValidationError

from app.platform.settings import PlatformSettings
from app.platform.tls import verify_option

PEM = b"-----BEGIN CERTIFICATE-----\nMIIB\n-----END CERTIFICATE-----\n"


def test_secrets_file_overrides_env_file(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.chdir(tmp_path)
    for name in ("APP_DATABASE_URL", "APP_NAME", "AUTH_SECRET_KEY"):
        monkeypatch.delenv(name, raising=False)
    (tmp_path / ".env").write_text(
        "APP_NAME=Portal\nAPP_DATABASE_URL=sqlite:///./data/app.db\n", encoding="utf-8"
    )
    (tmp_path / "secrets").mkdir()
    (tmp_path / "secrets" / "app.env").write_text(
        "APP_DATABASE_URL=oracle+oracledb://app:pw@db:1521/?service_name=APP\n"
        f"AUTH_SECRET_KEY={'k' * 40}\n",
        encoding="utf-8",
    )

    settings = PlatformSettings()

    assert settings.name == "Portal"
    assert settings.database_url.startswith("oracle+oracledb://app:pw@")
    assert settings.auth.secret_key is not None


def test_ca_bundle_is_used_for_outbound_verification(tmp_path: Path) -> None:
    bundle = tmp_path / "ca.cer"
    bundle.write_bytes(PEM)

    assert verify_option(PlatformSettings(_env_file=None)) is True
    assert verify_option(PlatformSettings(_env_file=None, ca_bundle=str(bundle))) == str(bundle)
    assert verify_option(PlatformSettings(_env_file=None, ca_bundle="")) is True


@pytest.mark.parametrize("content", [None, b"\x30\x82\x01\x0a binary DER"])
def test_missing_or_non_pem_ca_bundle_is_refused(tmp_path: Path, content: bytes | None) -> None:
    bundle = tmp_path / "ca.cer"
    if content is not None:
        bundle.write_bytes(content)

    with pytest.raises(ValidationError, match="APP_CA_BUNDLE"):
        PlatformSettings(_env_file=None, ca_bundle=str(bundle))


def test_tls_verification_can_only_be_disabled_outside_production() -> None:
    assert verify_option(PlatformSettings(_env_file=None, tls_verify=False)) is False
    with pytest.raises(ValidationError, match="APP_TLS_VERIFY=false"):
        PlatformSettings(_env_file=None, environment="production", tls_verify=False)
