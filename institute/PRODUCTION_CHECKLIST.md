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

- Login/authentication epoch revalidation after asynchronous work; session recheck after parsing protected request bodies.
- Up to six builders per project, shared milestones, private profiles, team removal and reapplication, faculty/admin review queue and reporting.
- Administrator-issued short-lived, hashed, single-use non-admin recovery codes; password reset revokes all sessions. Operator-only admin recovery command.
- Online SQLite backup, integrity verification, legacy migration, isolated restore invalidating sessions and access codes; all tested with synthetic data.
- Milestone due date and blocker validation, explicit blocker clearance, structured review decisions and restricted assessment visibility; rejection of incomplete or non-passing approvals, stale and cross-tenant reviews; v0.3 migration preserves prior rows.

## Required before handling real institute data
- [ ] Agree with institute on acceptable-use policy, data handling, retention/deletion, access, and consent. Student data must be minimized; assess applicable privacy obligations.
- [ ] Provision HTTPS hostname and persistent disk, scheduled encrypted off-site backups, real-host restore drill, operational monitoring and incident response. Verify production Secure cookies and exact Origin behind actual proxy.
- [ ] Approve operational identity-verification and recovery policy, including who may administer recovery. Tested manual member and operator-only admin recovery are implemented. No automated email verification or MFA yet; owner must manually verify invite recipient. Plan institute SSO/MFA for broader deployments.
- [ ] Enforce institute-approved tool URLs and establish review/security standards for external tools; an approved library listing is not a guarantee of safety. Do not post sensitive data to unverified external tools.
- [ ] Add persistent rate limit/edge protection, resource and load tests, accessibility audit, independent security review and dependency/runtime patch management.
- [ ] Conduct first-time-user onboarding sessions with real institute pilot participants; v0.5 includes interactive role guides and a written manual.
- [ ] Add moderation and abuse reporting, account data export/deletion and customer support process; define feedback, service terms and pilot acceptance.
- [ ] Review actual hosting cost and backup/storage capacity; migrate to a managed DB before horizontal expansion.
- [ ] Add pagination to tools/audit/project/review listings (currently bounded); faculty/admin reports are implemented, additional report/export formats remain optional.
- [ ] Obtain approval for production hosting and live institution onboarding; no deployment or outreach assumed.

## Verification limitation
30 automated tests passed on Node 24.24.0 (19 API/operation/migration/static-asset tests and 11 DOM-construction/contrast smoke tests, including role-specific tutorials, entry help and navigation). Frontend and server syntax checks passed. Full browser interaction and visual desktop/mobile validation remain pending because the execution environment did not contain a working Chromium binary. Optional browser-check script is provided; it has not run through real rendering.

Do not promise that the service is fully secure, compliant, enterprise-scalable, or universally production-ready until these gates are addressed.
