# Blynx ToolHub 0.3 — threat model and limitations

**Scope:** a single Node 24 instance with SQLite WAL and same-origin browser UI. Tenants share schema and process but never a client-trusted organization ID. Synthetic test records only; no external URL fetching/uploads, payment or email integration.

| Threat | Controls | Residual risk / gate |
|---|---|---|
| Cross-tenant or object access | Membership derived from session; parameterized tenant predicates and composite FKs; role/object checks per API | Independent code/security review and negative regression tests for each new route |
| Stolen or invalidated sessions | Random hashed DB tokens, ten-hour expiry, HttpOnly/SameSite, Secure in HTTPS, explicit exact Origin + CSRF, logout and revocation. Auth version checked after login password verification. | DB/host compromise, shared-device use, connection/proxy misconfiguration; MFA/SSO not implemented |
| Unauthorized recovery | Operator-verified admin, active member eligibility, hashed single-use 30-minute code, expiry, session revocation, controls on issuance and redemption, audit | Manual identity verification can be socially engineered; private delivery policy and MFA needed; no email sent |
| Role escalation / workflow abuse | Server-controlled roles and ownership, scoped applications, bounded team size, milestone completion and blocker clearance, explicit validated review criteria, reviewer-only approval, no self-review | Malicious or compromised reviewer can mark all criteria as passed without testing; scorecards are human attestations, not automated security certification. Excessive submissions require moderation |
| SQL injection, stored XSS, SSRF | SQL statements use parameters; string/enum/URL validation; text nodes instead of HTML, CSP; no server requests to submitted URLs | External links may lead to harmful sites; institute tool-domain review, malware review and safe-use policy needed |
| Denial of service | Limited JSON size, request/header timeouts, rate limiting and bounded concurrent password work | Per-process rate limits reset and can group proxy traffic; edge limits, sustained load testing and operational alerts remain gates |
| Data loss / stale state | WAL, idempotent migration, verified online backup and isolated restore, fresh tokens after restore, no overwrite | Backups contain private records; encrypt off-host, restrict access, schedule, monitor and routinely practice restoration on production-equivalent host |
| Privacy / audit | Private workspace, minimum profile fields, role-restricted audit, detailed assessment/feedback limited to authorized project participants and reviewers, no plaintext tokens in DB or logs | Deletion/export/retention, audited privileged operator access and legally appropriate data-processing arrangements not yet implemented |
| Dependency compromise | No third-party runtime dependencies and committed lockfile | Node/runtime/OS patches and hosting supplier review still required |

No claim of regulatory compliance or guaranteed security. Do not use a real institute until production checklist and independent review are complete.
