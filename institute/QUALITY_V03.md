# Blynx v0.3 — delivery and review quality
31 Dec 2026 · tested implementation, synthetic data only

## Before / after
| Workflow | v0.2 (verified from source) | v0.3 (implemented and tested) | Remaining |
|---|---|---|---|
| Student plans a milestone | Title and done state | Title, expected deliverable, optional date, contributor, explicit blocker, edit and completion gate | Assignment and per-member contribution analytics |
| Recover from blocked work | No explicit blocker | Visible blocker and overdue indicators; explicitly clear blocker before completion | Notifications and dependencies |
| Review a submission | Decision and free text | Five displayed criteria, blank initial choices, server-validated scorecard and evidence; approval requires all criteria meet | Custom rubrics, per-criterion comments, independent security review |
| Address revisions | History with free text | Revision callout above plan, criterion results, explicit resubmission with previous title/description/URL | Submission diff, attachments and immutable artifact references |
| Publish and reuse | Approved solution in private library | Same workflow; nonparticipants cannot see internal assessment feedback | Tool ownership lifecycle, URL verification |
| Responsive interface | CSS only | Stage rail, compact plan and stacked mobile review controls; DOM tests confirm semantic elements | Actual browser overflow, interaction, zoom and visual checks |

Competitive quality remains a target, not verified parity. The delivery and review features were selected independently from the product workflow and prior competitor findings. Comparison with Riipen, Devfolio, Unstop, GitHub Projects and campus directories has not been rerun in equivalent task sessions. Their current implementation, ratings, speed and mobile experience are not established by this code change.

## Verification
- Node 24.24.0: `npm run check` and `npm test` passed (21/21).
- Backend regressions include role/object/tenant isolation, invalid date and blocker, invalid/missing review values, non-passing approval, changes and resubmission, restricted scorecard disclosure and additive migration.
- Three dependency-free DOM construction tests exercise UI controls and states. They do not emulate CSS layout or native browser validation.
- Real Chromium launch attempted and failed: browser executable missing. Python Playwright smoke script included; run it with browsers installed. Firefox and WebKit not tested.
- No build/bundler required for static ES modules. No runtime dependency added.
- No production hosting, main branch, real institution records or sales actions changed.

## Decisions and remaining gates
Fixed criteria are initial product defaults; refine with faculty/student discovery. Date-only deadlines are local calendar dates, not time-zone-qualified commitments. A reviewer can still attest falsely; approvals do not prove security. Existing assessments remain unscored after migration. Keep the existing approved synthetic preview unchanged until an explicit release approval. Production release checklist still applies.
