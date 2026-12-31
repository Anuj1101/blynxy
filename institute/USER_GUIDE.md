# Blynx Institute ToolHub — User manual

Version 0.5 · For students, faculty and institute administrators

Blynx connects campus needs with student builders and qualified reviewers. A member posts a problem, students propose solutions, selected builders deliver a tool, and a reviewer approves it for the institute's private library. Blynx links to externally hosted tools; it does not host their source code or databases.

## 1. Access your institute

- **Sign in:** enter the institute code, your registered email and password, then select **Sign in**. The institute code comes from your administrator and may differ from the displayed institute name.
- **First-time member:** ask your administrator for an invitation. Select **Join workspace**, paste the one-time code, enter your full name and choose a password of 12–128 characters. Your email and role are bound to the invitation. Codes expire after 48 hours.
- **Forgot your password:** ask your administrator to verify your identity privately and issue a recovery code (valid for 30 minutes, one use only). Select **Recover account**, enter the code and set your new password. Administrators must contact the service operator.
- To change a known password, open **Account → Change password**. All active sessions are revoked on change.
- Never share passwords, invitation codes or recovery codes publicly.

On the free preview, use the supplied demo accounts and institute code, not your personal password or real institute data. Test data may reset on deployment or restart. The preview is not a production data store.

## 2. Find your way around

| Screen | What you can do |
| --- | --- |
| Overview | Find a featured problem, see the genuine project lifecycle counts, and start the tutorial. |
| Problem board | Search and filter campus problems; open a problem to act on it according to your role. |
| My projects | See problems you requested or joined and follow milestones. |
| Tool library | Find approved tool links for your institute. |
| Help & tutorial | Follow role-specific steps with examples, direct navigation and common questions. |
| Workspace menu → Post a problem | Describe and publish a new campus need. |
| Workspace menu → Account | Change your password; for students, edit the developer profile. |
| Workspace menu → Faculty & reports | Faculty and administrators: view reports and the review queue. |
| Workspace menu → Administration | Administrators: invite, manage access, recover member accounts and view audit events. |

On a phone, expand Workspace menu for its additional screens. Help & tutorial remains visible in the main navigation. Use Next step or Previous step, or choose a step from All tutorial steps. Open the relevant screen directly from the tutorial; return to Help & tutorial to resume within the same page session. The guide does not submit anything for you.

## 3. A practice exercise: lab equipment reservation

Use synthetic data in a demo. The following workflow requires different member accounts; a builder cannot approve their own work.

### Requester (any member)

1. Select **Post a problem**.
2. Example title: Lab equipment reservation.
3. Category: Academics. Example team capacity: 2.
4. Example description: Students cannot tell when shared lab equipment is available. Build a reservation tool with conflict prevention, clear availability and keyboard-friendly booking.
5. Select **Publish problem**. The problem appears on the Problem board with the Open status.
6. Open the request later, read **Builder applications**, then select **Accept into team** for suitable applicants or **Decline**. Faculty and administrators can also select applicants. Capacity limits selection. A reviewer may remove a builder while development is open.

### Student builder

1. In **Account → Developer profile**, add skills, a short bio and optionally a portfolio URL; select **Save developer profile**.
2. Open **Problem board**, filter Open and find the reservation problem. Select **View problem**.
3. In **Apply to build**, enter Your approach (for example: “Build an availability calendar, validate booking conflicts and test the interface with synthetic reservations”). Select **Submit application**.
4. Wait for acceptance. You cannot apply to a problem you posted or to a problem that is no longer accepting applications. If declined, you may reapply when slots are available.
5. Once accepted, use **My projects → Open project**. In **Milestone plan**, add deliverables such as reservation form, conflict validation, accessibility checks and setup instructions. Include a due date where useful.
6. Use **Edit milestone** to change its details and status. When blocked, describe the blocker. Resolve and clear the blocker before marking it Complete. Past incomplete due dates are overdue.
7. Deploy the actual software to a separate authorized HTTPS host. In Blynx, fill Tool title, Description and HTTPS tool URL; select **Submit for review** once all existing milestones are complete. Include instructions for testing in the description or linked tool.
8. Read **Submission history** and any Revision requested feedback. Correct the specific issues, update milestones and resubmit. An eligible independent reviewer approves the tool; Blynx does not automatically publish it.

### Faculty reviewer / eligible requester or administrator

1. Faculty and administrators open **Faculty & reports → Review queue → View problem**. A student requester can open their own problem from the board or My projects.
2. In **Submission history**, open the external tool and verify it solves the requested problem. Use only authorized test data. Do not open or share sensitive information with suspicious external sites.
3. In **Assess submission**, choose an assessment for each criterion:
   - Functionality: does it solve the stated problem?
   - Security & privacy: are data access and handling appropriate?
   - Usability & accessibility: can intended users navigate and use it?
   - Maintainability: can the institute maintain or hand it over?
   - Documentation: can users and maintainers understand and operate it?
4. Provide evidence and feedback. If any criterion needs revision or was not assessed, request changes rather than approve. Approval requires every criterion to meet expectations.
5. Choose the review decision and **Save review**. Changes requested returns the problem to development with feedback; approval places the tool in the private library.
6. Never review a submission you authored or one made by a team in which you are an accepted builder.

### Institute administrator

1. In **Administration → Invite a member**, enter the recipient's email and choose student or faculty. Select **Generate invite**.
2. Verify the intended recipient through a trusted private channel and share their single-use invitation. They must complete Join workspace within 48 hours.
3. In **Institute members**, suspend/reactivate access when appropriate. Suspension revokes sessions. For a verified active non-admin member, select **Issue recovery code** and share securely within 30 minutes.
4. Use **Recent audit events** to review recent recorded changes. Use **Faculty & reports** to monitor project outcomes and review queues. These reports are operational summaries, not proof of external adoption.
5. Review project participation and submissions according to the same rules as faculty. Administrator recovery, bootstrap, backups and deployment are operator tasks (see README and PRODUCTION_CHECKLIST).

## 4. Understand project status

| Status | Meaning |
| --- | --- |
| Open | Awaiting builders; eligible students can apply if slots are available. |
| In development | Accepted builders work on milestones; remaining slots may accept more applicants. |
| In review | A submitted solution awaits an eligible independent reviewer. |
| Published | Approved solution appears in the institute's Tool library. |

A changes-requested decision returns the project to development. Past submissions and authorized review feedback remain available.

## 5. Common problems

- **Cannot sign in:** verify the institute code and registered email with your administrator, then check the password. Suspended accounts must be reactivated by an administrator.
- **Join code rejected:** it may be invalid, expired or already used. Ask the administrator to issue a fresh code.
- **Cannot apply:** confirm you are signed in as a student, the request is not yours, and applications are still open.
- **Cannot submit:** ensure you are an accepted builder, the project is In development and all existing milestones are complete.
- **Cannot approve:** you must be an eligible reviewer who is not part of the builder team; every criterion must meet expectations and you must supply feedback.
- **Cannot see a tool in library:** it must be approved in your institute. A pending submission or requested revision is not published.
- **External tool is unavailable:** contact its maintainer or the institute administrator. Blynx stores a link; it does not guarantee external uptime, security or suitability.

For account/access issues, contact your institute administrator. For administrative recovery or service outages, contact your service operator.
