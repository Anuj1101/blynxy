# Blynx Institute ToolHub
An institute-scoped, invite-only problem-to-tool platform. Independent implementation of the commercial product in a separate directory; the existing Blynx application is unchanged.

## Run locally (Node.js 24 LTS)
```sh
cd institute
npm test
npm run demo
npm start
```
Open http://127.0.0.1:3000. The demo command creates a **synthetic** institute, two example accounts with a freshly generated password printed locally, and three problem examples. Use the displayed credentials. Run demo only once per database. Delete a disposable demo database before regenerating. The demo password and database must never be published.

For an empty real workspace, provision an administrator instead: inject the following environment variables securely (do not commit or paste passwords into shell history):

- `INSTITUTE_NAME` – display name
- `INSTITUTE_SLUG` – lowercase letters, numbers and hyphens; login code
- `ADMIN_NAME`, `ADMIN_EMAIL`
- `ADMIN_PASSWORD` – randomly generated 12–128 character password
- `DATABASE_PATH` – preferably absolute, persistent path

Run `npm run bootstrap` against the intended database before starting the service. It creates a new institute and admin atomically and does not overwrite existing accounts.

## Workflow
1. Admin provisions faculty and student users through 48-hour single-use invite codes, shared via a verified private channel. Invite acceptance binds the email and role from the server-side invitation, not client data.
2. An authenticated member posts a campus problem. Students other than the requester can apply. The requester, faculty or an admin selects exactly one builder; concurrent approvals cannot select two.
3. The accepted builder submits a description and HTTPS URL. Reviewers can request changes or approve the submission. The author cannot approve their own submission.
4. Approved solutions appear only in that institute's private tool library. External tools are links, not hosted or security-certified products.
5. Admin can generate invitations, suspend/reactivate members (with session revocation) and inspect recent workflow audit events. Users may change their passwords, revoking all sessions.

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
- Database backup: stop writes and back up with a SQLite-supported online backup operation, not a raw copy of a live WAL database. Encrypt backup storage and test restoration to an isolated test instance.
- Use dedicated service accounts and least-privilege operator access. Set up alerts and incident response. See PRODUCTION_CHECKLIST.md.

## Verification
`npm test` runs integration tests for authentication, login failure, cookie flags, origin/CSRF, tenant boundary and foreign keys, invite replay/expiry and privilege escalation, application authorization and concurrent approval, solution validation, revision and publishing, auditing, member suspension, password change, logout and session expiry.

The app has no payment integration, public registration, public tool publishing, file uploads, arbitrary script execution, emails, or fake live metrics.
