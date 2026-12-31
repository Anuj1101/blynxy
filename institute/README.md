# Blynx Institute ToolHub
An institute-scoped, invite-only problem-to-tool platform. Independent implementation of the commercial product in a separate directory; the existing Blynx application is unchanged.

## Run locally (Node.js 24 LTS)
```sh
cd institute
npm run check
npm test
npm run demo
npm start
```
Open http://127.0.0.1:3000. The demo command creates a **synthetic** institute, four example accounts with a freshly generated password printed locally, and three problem examples including a sample project team. Use the displayed credentials. Run demo only once per database. Delete a disposable demo database before regenerating. The demo password and database must never be published.

For an empty real workspace, provision an administrator instead: inject the following environment variables securely (do not commit or paste passwords into shell history):

- `INSTITUTE_NAME` – display name
- `INSTITUTE_SLUG` – lowercase letters, numbers and hyphens; login code
- `ADMIN_NAME`, `ADMIN_EMAIL`
- `ADMIN_PASSWORD` – randomly generated 12–128 character password
- `DATABASE_PATH` – preferably absolute, persistent path

Run `npm run bootstrap` against the intended database before starting the service. It creates a new institute and admin atomically and does not overwrite existing accounts.

## User manual and help
Open **Help & tutorial** in the workspace for interactive student, faculty and administrator guides, direct screen navigation and FAQ. Sign-in and join pages include credential and invitation help. See [USER_GUIDE.md](USER_GUIDE.md) for the complete manual and a synthetic lab reservation exercise.

## Workflow
1. Admin provisions faculty and student users through 48-hour single-use invite codes, shared via a verified private channel. Invite acceptance binds the email and role from the server-side invitation, not client data.
2. An authenticated member posts a campus problem. Students other than the requester can apply. The requester, faculty or an admin selects up to the configured team capacity (1–6, default 1). Approvals cannot overfill the team, and reviewers can remove members while development is open. Students may reapply after being declined if slots are available.
3. Accepted builders share a milestone plan with deliverables, optional date-only deadlines, contributor attribution and blockers. Due dates are calendar dates shown in the viewer’s local calendar; incomplete past dates show as overdue. A blocked milestone cannot be completed without explicitly clearing its blocker. Any accepted builder may submit a description and HTTPS URL once all created milestones are complete. Reviewers assess five fixed criteria (functionality, security/privacy, usability/accessibility, maintainability, documentation) and supply evidence/feedback; approval requires every criterion to meet expectations. Revision requests preserve review history and prefill the next submission. Detailed assessments are restricted to the author, accepted builders and authorized reviewers. Neither the author nor other accepted builders can approve the team’s submission.
4. Approved solutions appear only in that institute's private tool library. External tools are links, not hosted or security-certified products.
5. Admin can generate invitations, suspend/reactivate members (with session revocation) and inspect recent workflow audit events. Users may change their passwords, revoking all sessions. Student/faculty account recovery requires the institute administrator to verify identity privately and issue a 30-minute single-use code. Administrator account recovery is operator-only.

6. Students maintain a short developer profile visible to their application reviewers. My projects tracks submitted and accepted work; faculty/admin reports show category-level outcomes, contributors, milestones and pending reviews. Reports are not evidence of adoption outside Blynx.

## Architecture and safety
Zero third-party runtime dependencies; Node HTTP, SQLite (Node 24 built-in), same-origin browser UI. Tenant keys included in queries and composite foreign keys; tenant/role/owner fields never supplied by clients. Scrypt password hashing, opaque DB-hashed sessions, explicit origin and CSRF checks, HTTP-only SameSite cookies, production Secure flag, bounded JSON and user input, prepared SQL, restrictive CSP, no user content inserted as HTML. Authentication is local and invite-only. No production or demo secrets in code.

The first version targets a **single-instance institute pilot**, not a horizontally scaled enterprise SaaS. SQLite WAL requires a persistent local disk, regular backups and restore tests; do not use an ephemeral filesystem or multiple replicas. The built-in DB interface is tied to Node 24. Consider PostgreSQL before expanding to multiple instances. In-memory throttling is per instance; behind reverse proxies it may group users by proxy IP. Configure trusted edge rate limits and validate proxy behavior before exposure.

## Production environment
- `NODE_ENV=production`
- `APP_ORIGIN=https://your-approved-host.example` (exact origin, no trailing slash)
- `DATABASE_PATH=/absolute/persistent/path/blynx.sqlite`
- `PORT` from host (default 3000)
- Start: `npm start` from institute directory.
- Liveness: GET `/healthz`.
- Use HTTPS at the reverse proxy; no direct public HTTP access. Provision persistent storage, then bootstrap using securely injected administrator credentials. Never deploy synthetic accounts.
- Limit processes/requests at the edge, configure monitored logs without credentials, restrict disk and backup access, test restore, ensure an upgrade/rollback plan. Do not blindly deploy to Render free ephemeral storage.
- Backup and restore: use the tested SQLite online backup and isolated restore tooling below; do not copy a live WAL database manually.
- Use dedicated service accounts and least-privilege operator access. Set up alerts and incident response. See PRODUCTION_CHECKLIST.md.

## Operations: backup, isolated restore, administrator recovery
All commands run in the institute directory on an operator-controlled host. Never expose the database, generated codes, or administrative environment variables to clients. Use private directories and securely injected credentials; do not commit or paste credentials into shell history.

- **Backup:** set `DATABASE_PATH` to the live database and `BACKUP_DIRECTORY` to an existing private backup directory. Run `npm run backup`. The online SQLite backup captures committed WAL data, creates a fresh private folder, and runs integrity and foreign-key checks. Off-host encrypted storage, retention, scheduling, and monitoring are operator responsibilities.
- **Restore drill:** set `BACKUP_PATH` to a verified backup and `RESTORE_DIRECTORY` to an existing private directory. Run `npm run restore`. It restores into a new folder, invalidates sessions, invites and recovery codes, and checks integrity. It never overwrites the running DB. Smoke-test a local isolated instance using the printed path. Only after authorization, stop the live instance, preserve the current DB, switch the configured database path, restart and monitor. Restoring older data can also restore outdated membership/password state; revalidate accounts and rotate credentials as necessary before live access.
- **Recover an administrator:** stop the service, set `DATABASE_PATH`, exact `INSTITUTE_SLUG`, `ADMIN_EMAIL`, and securely injected new `ADMIN_PASSWORD`, then run `npm run recover-admin`. It resets only an active matching admin, revokes sessions, increments the authentication version, and records an operator recovery event. Restart the service after verifying the operator's authority and identity.
- Upgrade: back up first; startup applies idempotent migrations for team capacity, authentication version, milestone description/due date/blocker and review scorecard/review time. Legacy problems retain capacity 1; legacy milestones have no deadline or blocker, and legacy reviews are shown without fabricated assessments. No existing tables are dropped by the migration. Verify in the isolated restore before using a real database.

## Interface
v0.5 adds the campus handbook: role-specific tutorial steps, actionable guidance, login assistance and a complete written manual. It uses the same permissions and makes no automatic data changes. v0.4 introduces the Campus workbench design: role-aware project emphasis, actionable lifecycle counts, compact problem register, accessible native navigation and earlier review/delivery controls. See DESIGN_SYSTEM.md for design decisions and remaining browser gates. Original OFL font files and licenses are included under public/fonts; no external font requests.

## Verification
`npm test` runs integration tests for authentication, login failure, cookie flags, origin/CSRF, tenant boundary and foreign keys, invite replay/expiry and privilege escalation, application authorization and concurrent approval, solution validation, revision and publishing, auditing, member suspension, password change, logout and session expiry.

The expanded suite also checks simultaneous team selection, milestone and report permissions, password recovery replay/expiry, authentication race resistance, legacy-schema migration, online backup, isolated restore and administrator recovery. v0.3 adds migration regression and dependency-free UI construction tests for student, reviewer and revision screens (not a browser). On 31 Dec 2026, v0.4 passed `npm run check` and all 26 automated tests on Node 24.24.0, including role-aware overview, stage navigation, section ordering, palette contrast, pagination and static font serving. v0.5 adds four guide/auth/navigation tests, bringing the total to 30. Real Chromium/Firefox/WebKit rendering remains unverified: the available Chromium launcher cannot find its browser executable. The updated optional browser script also verifies login guidance, all three role tutorials, the FAQ and navigation. The optional `scripts/browser-check.py` covers synthetic student/faculty interaction and horizontal overflow at 360px, 768px and 1440px when Python Playwright and a browser binary are installed. Set `BLYNX_QA_SCREENSHOTS` to a scratch directory to capture synthetic overview, milestone and review screenshots. Run it as `python scripts/browser-check.py chromium` (or `firefox` or `webkit` after installing the corresponding browser). Keyboard and screen-reader audits, device-specific behavior and performance still need real testing.

The app has no payment integration, public registration, public tool publishing, file uploads, arbitrary script execution, emails, or fake live metrics.
