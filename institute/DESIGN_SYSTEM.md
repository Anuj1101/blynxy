# Blynx v0.4 — Campus workbench
## Design subject and intent
Blynx is a private institute workspace for students, faculty and administrators to turn real campus problems into reviewed, reusable tools. It is a working product, not a marketing landing page. The first job is to find a meaningful challenge or the next piece of work.

## Pass 1: plan
| Token | Value | Meaning |
|---|---|---|
| Ink | #192744 | Main reading and project titles |
| Drafting paper | #F2F5F8 | Quiet workspace ground |
| Surface | #FFFFFF | Forms and project information |
| Workshop cobalt | #2949B9 | Actions and current development stage |
| Safety amber | #9B5A12 | Blockers and review attention |
| Verified green | #17634A | Accepted or published outcome |

Muted, border, and status backgrounds are derived practical supporting colors. Meaning is also conveyed in text, not color alone.

- Barlow Condensed bold: project titles and main page headings, modeled on lab/workshop sign lettering. Headings 36–68px depending on hierarchy and screen, compact leading.
- IBM Plex Sans regular/bold: technical and instructional reading, aligned labels, controls, and lists (body 16px, supporting text 13–15px). Form labels and actions are bold. Both OFL families are unmodified original local TTFs; licenses ship with the source. No third-party font request.
- Layout: left-aligned text, restrained cool-tone navigation. One two-part workbench on desktop, with live project and lifecycle, then a register rather than a grid of identical cards. At narrower widths the problem comes before lifecycle. Details put active delivery/review work before passive metadata.
- Use borders to separate actual groups. Do not use decorative labels, exaggerated statistics, stock images, gradient washes, arrows on every link, or entrance motions.

Wireframe:
```
Desktop                 Narrow
Navigation | Overview   Brand    Sign out
           | Workbench  Navigation
           | Problem    Overview
           | Lifecycle  Live problem
           | Register   Lifecycle
                        Recent problems
```

## Pass 2: design critique and revision before build
The previous overview had a gradient welcome banner, generic stat cards, and title-case promotional microcopy. A proposed alternative with a decorative campus illustration or a giant count would still resemble a template and add no real information. Revised: feature an actual problem from the current institute; make four real stage counts actionable filters and put the reviewed-tool directory on the final stage. Faculty/admin prefer a waiting review, if one appears in the latest page of problems. Do not invent a priority or claim campus-wide ordering beyond the returned page. Remove a duplicate feature from the recent register and omit an empty recent section.

The authentication hero uses the actual three-step progression. A compact menu allows primary work destinations to remain visible on mobile; role-restricted secondary destinations and sign-out remain available. In project details, review controls move earlier when there is a submission awaiting review; builders see active milestones and the submission gate before passive team details. DOM order follows visual order.

## Post-build self-review
- Original design concentrates expressive condensed typography on the feature; most other elements are restrained and practical.
- Avoided dark/acid theme, cream/terracotta, gradient hero, faux activity data, template badges and identical stats cards. Reduced visual repetition with one feature and a register.
- Added visible keyboard focus, skip link, busy status, native collapsible menu, disabled boundary pagination, a reduced-motion rule and local fonts. No arbitrary animation.
- Font assets add about 530 KiB before transfer compression; deliberately used unmodified licensed files. Production performance and font-display behavior need measurement.
- CSS colors and core interactions have automated checks; no claim of full WCAG compliance. Longer strings, native controls, actual horizontal overflow, screen readers, font wrapping and device rendering still require a browser audit.
- Responsive browser-check script now includes stage filter, role menu and optional screenshots at 360/768/1440px. Chromium executable unavailable in this execution environment; no screenshots fabricated.
- No business rules, tenant boundary, authentication or data model changed; static font paths are specifically allowlisted.
