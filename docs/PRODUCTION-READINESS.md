# ABG Impact Hub: Production-Readiness Checklist (v1.0)

This is the working checklist for the v1.0 release. It lives in the project so progress carries across development sessions.
Status key: **Done** (implemented and verified by a test or by inspection), **Partial** (some of it done, the rest listed),
**Blocked** (needs an account, approval or decision outside the code), **Open** (not started), **N/A** (doesn't apply, with the reason).

Recovery point before this pass: git tag `v0.9-pre-release-audit` (commit `f5ba47a`).

## Phase 1: Audit baseline (Dec 8, 2026)

| Area | Finding | Priority | Status |
|---|---|---|---|
| Routes | 30 in-app routes, state-based. **Browser Back/Forward did nothing**, the URL never changed, and only a few pages could be deep-linked. | P1 | Done |
| Page titles | Every page was titled "ABG Impact Journal" (old name). | P2 | Done |
| Error handling | No error boundary: one rendering error would blank the whole app. | P1 | Done |
| 404 | Unknown paths fell through to the landing page without explanation. | P2 | Done |
| Performance | Main app download 906 KB gzipped: pdf-lib and fontkit (~1.3 MB raw) were bundled up front because two editor helpers imported them statically. | P1 | Done |
| Console output | No `console.log` calls in the app. | n/a | Done |
| Placeholder text | None found in the UI. | n/a | Done |
| Reduced motion | Global `prefers-reduced-motion` rule already disables animations and transitions. | n/a | Done |
| Branding | Login page heading, boot screen and `<title>` still say "Impact Journal"; theme color is the old background. | P2 | Done |
| Settings | Spec v1.0 asks for My Profile / Organization / Team & Access / Brand & AI / Data & Privacy. | P2 | Done |
| Home | Personal greeting removed on Dec 3; no recent stories or activity. | P2 | Done |
| Help | Only the Interview Guide; no central help, FAQ or first-run guidance. | P2 | Done |
| Version / changelog / footer | Version 1.0.0 in package.json but not shown; no changelog or copyright line. | P3 | Done |
| Security: auth | Passwordless, invitation-only (Supabase Auth `shouldCreateUser: false`). Deactivation is a long ban. | n/a | Done (reviewed) |
| Security: Edge Functions | All staff functions verify the bearer token server-side; admin actions check the role and write `audit_log`. CORS is `*` (acceptable for bearer-token APIs, tightening recommended). | P3 | Partial (see security review) |
| Security: AI usage limits | Request size caps exist; no per-user hourly cap on the `ai` function. | P2 | Blocked: needs an Edge Function deploy. Interim control: Anthropic spend limit (admin guide). |
| Security: headers | X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy present. No HSTS or CSP. | P3 | Partial: HSTS added; CSP recommended, not enabled (needs a live test) |
| Database | Every table enables RLS. **Gap:** any active user could delete a story through the API (the UI limits it to admins). | P1 | Partial: fix written (`supabase/v1-hardening.sql`); blocked on ABG's OK to run it in production |
| Backups | Admin "Full backup (ZIP)" in Reports & exports; Supabase daily backups depend on the plan. | P2 | Documented in technical guide |

## Phase 2–3: Design system, Home, navigation, Settings

- [x] Design tokens centralized (`--ed-*`, `--art-*` in `src/styles.css`); buttons, inputs, tabs, panels share them. *Done (Dec 3–7).*
- [x] Browser Back/Forward and shareable URLs (`/app#materials?tab=library`). *Done.*
- [x] Page titles per page ("Materials · ABG Impact Hub"). *Done.*
- [x] Settings: five areas per the v1.0 spec, one at a time, admin areas hidden from standard users. *Done.*
- [x] Home: personal greeting, recent stories, items needing attention. *Done.*
- [x] Global search covers stories, materials, references and pages. *Done (existing; relocated pages verified Dec 7).*

## Phase 4: Impact Journal and Impact Insights

- [x] Autosave with visible status in interviews and the Studio editor; unsaved-change warning on interviews. *Existing, verified by test-story and test-creative.*
- [x] Unique-person counting, staff separated from students, demo/test excluded from reporting. *Existing, verified by test-impact (37 checks).*
- [x] Recovery for deleted stories: Recently deleted keeps them 30 days; administrators restore them. *Done, verified by test-settings (delete → restore). Links from other stories aren't restored (known limitation).*

## Phase 5: Material Builder and Reference Library

- [x] Exactly four categories (Impact Report, Partnership Packet, Slide Deck, One-Pager). *Done.*
- [x] Flexible document generation, section editing, AI refinement, versions, layout QA before export, PDF/PNG/PPTX. *Done (Creative Studio, test-creative 79 checks).*
- [x] Reference library with categories, permissions, processing status, AI-use labels. *Existing, verified by test-references (42 checks).*

## Phase 6: Microinteractions, accessibility, responsive, performance

- [x] Focus rings, toasts, skeletons, disabled states, reduced motion. *Existing; spot-checked.*
- [x] Main bundle reduced from 906 KB to ~390 KB gzipped (pdf-lib loads on first export). *Done.*
- [x] Settings and Home checked at 390 px wide. *Done.*

## Phase 7: Security and reliability

See `docs/SECURITY-REVIEW.md`. Fixed: story deletion enforced server-side (script ready). Recommended: AI per-user cap, CORS, CSP.

## Phase 8: QA

See `docs/TEST-RESULTS.md`: 8 suites, 382 checks, 0 failures.

## Phase 9: Deployment and handoff

- [x] Favicon and app icons (official palette B). *Existing.*
- [x] Branded login page, custom 404, app error page, version and changelog, copyright footer. *Done.*
- [ ] Branded invitation and sign-in emails. *Blocked: templates are edited in the Supabase dashboard (Authentication › Email Templates). Ready-to-paste HTML in `docs/email-templates/`.*
- [ ] Custom domain `impact.artsbridgingthegap.org`. *Blocked: needs ABG's DNS and approval. Steps in the technical guide.*
- [x] Quick-start guide, administrator guide, technical documentation, operating costs, ownership and maintenance, demo script, roadmap, release notes. *Done (`docs/`).*

## Phase 10: Release review

- [ ] Remove test accounts and demo data from production. *Blocked: needs ABG's approval (steps in the admin guide, "Before go-live").*
- [ ] Deploy v1.0 to production. *Waiting for approval.*
