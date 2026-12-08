CERTS  -  corporate CA certificates for outbound TLS
====================================================

Put your organisation's root CA here when the app calls internal HTTPS services (SSO,
mail relay, webhooks, directory) whose certificates are issued by that CA.

1. Export the root CA as "Base-64 encoded X.509 (.CER)" (PEM). DER/binary .cer files are
   refused. Several certificates may be concatenated into one file.
2. Save it here, e.g. certs\ca.cer.
3. In .env set   APP_CA_BUNDLE=certs/ca.cer
4. Restart: run.bat, or service.bat restart.

This folder is kept when you copy a new release over the app folder (only this README is
replaced). Certificates are public, but keep them out of source control: they identify your
infrastructure. Never put private keys (.key, .pfx) here; the IIS HTTPS certificate belongs
in the Windows certificate store, bound to the IIS site.
