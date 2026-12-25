# Pilot release gates

This is a security-conscious initial release candidate, not a certification of production readiness.

## Implemented and covered by integration tests
- Tenant-scoped authorization and DB foreign keys; invite-only signup.
- Password hashing, sessions, origin and CSRF protection; input validation and parameterized SQL.
- Student applications, reviewer selection, solution submission, changes requested, approval, private library.
- No hardcoded production credentials; no public registration.
- Node HTTP security headers and restricted static routes.
- Audit trail for workflow transitions (not immutable forensic logs).
- Concurrent selection test and negative permission tests.

## Required before handling real institute data
- [ ] Agree with institute on acceptable-use policy, data handling, retention/deletion, access, and consent. Student data must be minimized; assess applicable privacy obligations.
- [ ] Provision HTTPS hostname and persistent disk, backups, restore drill, operational monitoring and incident response. Verify production Secure cookies and exact Origin behind actual proxy.
- [ ] Add a tested secure admin recovery and password reset process. Signed-in password change and member suspension/session invalidation are implemented. No automated email verification or MFA yet; owner must manually verify invite recipient. Plan institute SSO/MFA for broader deployments.
- [ ] Enforce institute-approved tool URLs and establish review/security standards for external tools; an approved library listing is not a guarantee of safety. Do not post sensitive data to unverified external tools.
- [ ] Add persistent rate limit/edge protection, resource and load tests, accessibility audit, independent security review and dependency/runtime patch management.
- [ ] Add moderation/reporting, account data export/deletion and customer support process; define feedback, service terms and pilot acceptance.
- [ ] Review actual hosting cost and backup/storage capacity; migrate to a managed DB before horizontal expansion.
- [ ] Add pagination to tools/audit lists and role-based institute reporting as demand grows.
- [ ] Obtain approval for production hosting and live institution onboarding; no deployment or outreach assumed.

## Verification limitation
Automated API tests ran locally; full browser interaction and visual desktop/mobile validation remain pending because the execution environment did not contain a working Chromium binary.

Do not promise that the service is fully secure, compliant, enterprise-scalable, or universally production-ready until these gates are addressed.
