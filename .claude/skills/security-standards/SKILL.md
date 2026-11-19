---
name: security-standards
description: Audit trust boundaries, authentication, authorization, input handling and secrets.
---

# Security standards

Start with the assets, actors and trust boundaries relevant to the change. Trace untrusted input
to sensitive operations and check whether server-side authorization actually gates them.

Review as applicable: password hashing; token lifetime, rotation and revocation; cookie and CSRF
settings; origin and proxy handling; injection and traversal; upload validation; rate limits;
webhook authenticity and replay; secrets, PII and logs; dependency advisory evidence; and secure
failure behavior. Do not assume a security control works without examining its use and placement.

Report supported findings with severity, code location, realistic impact and remediation. Name a
CWE only when it fits. Explicitly identify assumptions, unverified dependencies and missing evidence;
never invent a vulnerability. If a secret is exposed, raise rotation and incident handling.
The security auditor is read-only and relies on separately supplied test results.
