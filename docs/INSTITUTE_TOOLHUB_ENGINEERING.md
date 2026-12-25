# Blynx Institute ToolHub — engineering brief

Status: product/engineering requirements, not implemented or security-certified.

## Product
An institute-scoped problem-to-tool platform: verified campus members submit real problems; developers apply or form a team; requesters/faculty review working solutions; accepted tools enter the institute library. A student retains their own developer identity. A college must not see another college's private records. Pilot with consenting institute staff and students; no existing partnership is assumed.

## Implementation direction
Prefer a fresh, maintainable vertical slice over blindly inheriting prototype code. Preserve existing main branch; develop exclusively on `develop/institute-toolhub`. Choose stable, supported versions, locked dependencies, documented environment configuration, minimal infrastructure and testable server logic. Do not commit tokens, user records, private institute information or production credentials.

## MVP milestones (each runnable and tested)
1. Secure onboarding, authentication and organization membership, including invite/approval and explicit tenant role checks.
2. Searchable problem board, request ownership, visibility and category.
3. Developer applications and team membership; authorized state transitions and ownership.
4. Submission and review, including repository/demo URLs, documented license/collaboration and feedback.
5. Approved tool directory, responsive developer/requester/admin views, moderation, reporting and demo documentation.

Do not postpone authorization/security until polish. No unreviewed tool is represented as endorsed. No public demo or sales claims before approval.

## Security requirements
- Tenant-scoped entities and compound indexes; resolve the tenant and active membership server-side from the authenticated identity. Enforce object-level checks on every read/write/list and relationship. Default deny.
- Roles are institute-specific; no globally trusted client role, user-supplied owner ID, or unauthenticated membership changes. Verify an institute owner before production onboarding; initial demonstrations use synthetic records only.
- Password hashing with a vetted adaptive algorithm, safe session lifecycle with expiration and revocation, secure cookie/CSRF strategy if cookies are used, narrowly scoped CORS, login/invite rate limits, generic authentication failures, and no tokens in logs or URLs.
- Schema validation and field allowlists; no raw query objects from requests, string/URL limits and normalization, safe display of user content, no server-side fetching of arbitrary URLs and no file uploads in the first slice.
- Secret configuration via environment, no credentials in the public source, least-privilege database and separate test data, dependency lockfiles/review, backup and restoration documentation, privacy-aware audit events for sensitive actions. Threat model includes cross-tenant disclosure, role escalation, session theft and abuse of project listings.
- Accessibility, privacy, clear consent, and secure defaults are product requirements. A security assessment must name remaining risks; passing tests is not proof that an application is invulnerable.

## Release gate
Automated tests must cover signup/login and rejected credentials, logout/expiry, tenant A attempting to access tenant B by IDs or lists, forged role/tenant/owner inputs, membership transitions, invalid/oversized input, ownership of changes, authorized review/publish, and common abuse cases. Build frontend; verify mobile and desktop user flows, keyboard navigation, empty/error/loading states, and no real personal data in demo. Do not claim tests passed unless executed.

## Commercial path
Validate actual campus needs with authorized stakeholders, prepare a pilot using synthetic data, then propose annual institute licensing and a setup/support scope. Pricing and value claims remain hypotheses until researched. No spend, publication, outreach, contract or public deployment without approval.
