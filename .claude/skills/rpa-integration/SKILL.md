---
name: rpa-integration
description: Connect external services through reliable, testable adapters and authenticated webhooks.
---

# External integrations

Treat email, RPA, directory, SharePoint and webhook integrations as optional capabilities rather
than assumptions about an app. Agree the internal port and payload mapping with the owning service;
keep provider-specific details in the adapter.

Set explicit connection and request timeouts, validate outbound destinations, and use bounded
retries only for operations safe to retry. Document idempotency keys, ordering, duplicates, partial
failure and recovery. Verify inbound signatures, replay protection and authorization as appropriate.
Store credentials outside source control and redact sensitive fields from logs.

Test with fake providers, including timeout, failure and duplicate delivery. Never send real
messages, invoke production RPA, or access a real directory without explicit authorization. Report
required configuration, failure behavior, test evidence and external prerequisites.
