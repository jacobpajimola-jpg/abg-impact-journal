# ABG Impact Hub: Technical Documentation

For developers maintaining the Hub. Step-by-step first-time setup is in the repository `README.md` (Launch checklist).

## Architecture

```
Browser (React 18 + htm, no build-time JSX)
   │  static files                    │  data, auth, storage            │  AI and admin actions
   ▼                                  ▼                                 ▼
Cloudflare Pages ──────────── Supabase (Postgres + RLS, Auth, Storage) ── Supabase Edge Functions (Deno)
  /api/session  (keeps people signed in)                                    admin · ai · transcribe · speak
  /api/site     (reads artsbridgingthegap.org)                              canva · community
                                                                              │
                                                       Anthropic Claude API ──┤── Groq (Whisper, Orpheus TTS)
                                                                              └── Canva Connect API (optional)
```

- **One site** (`src/main.js`): `/` the staff Hub (signed in; visitors without a session see sign-in). `/share`, the former public story portal, is retired (v1.6) and shows a short notice with ABG's website and a staff sign-in link. Older `/app` links open the Hub and are rewritten to `/`. Any other path shows a branded 404.
- **Staff Hub** (`src/journal.js` plus feature modules) loads after sign-in as a separate chunk.
- **Routing** is state-based with browser history: every page change pushes `/#<page>?<params>`, so Back/Forward, bookmarks and reloads work. `LINKABLE` lists the pages that can be opened from a URL.

## Technology stack

| Layer | Technology |
|---|---|
| UI | React 18.3, htm 3.1 (tagged templates), plain CSS with design tokens (`src/styles.css`, `--ed-*` and `--art-*`) |
| Build | Vite 5 |
| Hosting | Cloudflare Pages (static files, `_headers`, Pages Functions in `functions/`) |
| Database, auth, files | Supabase: Postgres with row-level security, Auth (email OTP / magic link), Storage |
| Server functions | Supabase Edge Functions (Deno, TypeScript) in `supabase/functions/` |
| Documents | pdf-lib + fontkit (PDF), pptxgenjs (PowerPoint), pdf.js (previews, PNG), JSZip |
| AI | Anthropic Claude (Sonnet 5.5 default, Haiku 5.5 for quick tasks), Groq Whisper (transcription), Groq Orpheus (optional voice) |

## Source layout

| Path | Purpose |
|---|---|
| `src/main.js` | Entry: Supabase client, sign-in, landing, 404, portal routing, `window.__platform` API |
| `src/platform.js` | Data access: `docs` table as collections, materials, brand, backups, admin calls |
| `src/journal.js` | Staff Hub shell, navigation, Home, stories, Capture a Story (`CaptureView`, `CaptureReview`, `CapturedView`), the guided interview, Impact Insights, Settings, Help |
| `src/journal/checklist.js` | The live impact checklist: items built from the shared framework in `src/core/shared.js`, the checklist prompt, validation of replies against the transcript, the final checklist read off the full analysis, and the diff shown in review. Unit tests: `node tests/checklist.test.mjs` |
| `src/studio/` | Creative Studio: document schema, knowledge engine, compose, layout, QA, editor |
| `src/creative/` | Typesetting, PDF/PPTX renderers, references, legacy Studio pieces |
| `src/materials/` | Materials Library, templates, Content Bank, Pilot Results, Canva |
| `src/creative/render-pdf.js`, `render-pptx.js`, `export-ui.js` | Editable PDF and PowerPoint exports (one object per layout element), Edit in Canva (Design Import API via the `canva` function) |
| `src/brand/` | Brand Library (guide, assets, testimonials, projects) |
| `src/ui/marks.js` | ABG artistic element library for the interface (brush strokes, loops, organic shapes, marks) and the per-section compositions; decorative only. The palette tokens (`--x-*`) and the 1.4 look are the last layer of `src/styles.css` |
| `src/studio/art.js` | Creative directions for generated materials: squiggles, organic color shapes (`blobsFor`) and marks (`burstFor`), placed only where they clear content; `theme.palette: 'x'` selects the 1.4 palette (`ACCENTS_X`, `PAPERS_X` in `schema.js`), older documents keep theirs |
| `functions/api/` | Cloudflare Pages Functions (`session.js`, `site.js`) |
| `supabase/*.sql` | Database schema and policies, run in order (see below) |
| `supabase/functions/` | Edge Functions |
| `docs/` | This documentation set |

## Database

Run these in the Supabase SQL Editor, in order; each is safe to run again:
`setup.sql`, `admin-roles.sql`, `community.sql`, `materials.sql`, `materials-consolidate.sql`, `deck-alignment.sql`,
`brand.sql`, `creative-references.sql`, `creative-studio.sql`, `v1-hardening.sql`, `ai-usage.sql`.

| Table | Holds |
|---|---|
| `docs` | Journal data as JSON documents by path: `stories/`, `entries/`, `students/`, `staff/`, `metrics/`, `config/`, `members/`, `trash/` |
| `user_roles` | Who may sign in, their role (admin/user) and active status |
| `audit_log` | Access changes: invitations, roles, deactivation |
| `community_submissions`, `submission_events`, `community_invites`, `portal_preview_users` | Records from the retired Share Your Story portal (kept, read-only in practice; included in the full backup) |
| `mat_*` | Materials, templates, audiences, activity, Content Bank, outreach results |
| `creative_materials`, `creative_versions` | Creative Studio documents and their version history |
| `brand_*`, `reference_chunks` | Brand Library and searchable reference notes |
| `site_pages`, `site_sync`, `site_media` | Knowledge read from the official website, and photo approvals |
| `canva_connection`, `canva_oauth_states` | Optional Canva link (tokens encrypted) |
| `ai_usage`, `ai_settings` | Every AI request's tokens, searches and cost; the monthly budget and research settings (v1.7) |

Storage buckets: `recordings` (interview audio, and the spoken-question cache used by `speak`), `materials` (generated
files), `templates` (uploaded material templates), `brand` (private brand files and people photos).

Row-level security is on for every table. Helper functions `is_active_user()` and `is_admin()` (from `admin-roles.sql`)
are used by the policies.

## Authentication

Supabase Auth, passwordless: email one-time code or magic link, `shouldCreateUser: false` (invited addresses only).
The browser keeps the session; `/api/session` also keeps the refresh token in an HttpOnly cookie so people stay signed in
when a browser clears storage. Invitations are sent by the `admin` Edge Function. Deactivation is a long ban on the
auth user. "Log out on all devices" calls `signOut({scope: 'global'})`.

## Environment variables and secrets (names only)

**Cloudflare Pages** (Settings › Environment variables): `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`
(public by design), and for the Pages Functions `SUPABASE_URL`, `SUPABASE_ANON_KEY`.

**Supabase Edge Function secrets:**

| Secret | Used by | Required |
|---|---|---|
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` or `SUPABASE_SECRET_KEYS` | all (provided by Supabase) | yes |
| `ANTHROPIC_API_KEY` | ai, community, studio | yes |
| `ANTHROPIC_MODEL`, `ANTHROPIC_MODEL_FAST`, `ANTHROPIC_WORKSPACE_ID` | ai, community, studio | no (defaults set) |
| `AI_PRICES` (JSON, e.g. `{"claude-sonnet-5-5":{"in":2,"out":10}}`), `AI_SEARCH_PRICE` | ai, studio (cost tracking) | no (Dec 2026 list prices built in) |
| `STUDIO_SEARCH_TOOL`, `STUDIO_FETCH_TOOL`, `STUDIO_TIME_LIMIT_MS` | studio (tool versions, time limit) | no |
| `GROQ_API_KEY` | transcribe, speak | yes |
| `GROQ_WHISPER_MODEL`, `GROQ_TTS_MODEL`, `GROQ_TTS_VOICE` | transcribe, speak | no |
| `TTS_PROVIDER`, `GOOGLE_TTS_API_KEY`, `GOOGLE_TTS_VOICE` | speak (alternative voice provider) | no |
| `SITE_URL` | admin (invitation links) | yes |
| `CANVA_CLIENT_ID`, `CANVA_CLIENT_SECRET`, `CANVA_TOKEN_KEY` | canva | only for Canva |

Never commit values. `.env.example` lists the two browser variables with placeholders.

## Deployment

- **App:** push to `main` on GitHub; Cloudflare Pages builds (`npm run build`, output `dist/`) and deploys in about a minute.
  Every commit also gets a preview URL. Roll back from Cloudflare Pages › Deployments › "Rollback to this deployment".
- **Edge Functions:** `supabase functions deploy <name>` with the Supabase CLI (or paste in the dashboard editor).
  Functions are not deployed by pushing to GitHub.
- **Database changes:** run the SQL file in the Supabase SQL Editor. Keep every change in a new file in `supabase/`.
- **Releases:** update `src/version.js`, `package.json` and `CHANGELOG.md`; tag the commit (`git tag v1.0.0`).

### Story types (v1.6)

Capture a Story starts with **Who or what is this story about?**: Student, Staff or Event, plus a first name or the
event's name. The choice sets the checklist and analysis, is shown in the journal header (editable), and is carried to
review. Stories store `storyType: 'staff' | 'event'` (student stories have no `storyType`, as before). Event stories
store `eventName` and `eventInfo: {name, attendance, attendanceFrom}` and are never tied to a student or staff record.
Impact Insights counts each event once by name (case and punctuation ignored); attendance is the largest figure
recorded for that event, never summed across its stories, and never added to student counts. Older program-level
stories (no person, no event name) show as "Other story".

### Design system and navigation (v1.8)

- **Styles:** `src/styles.css` grew in layers; the last section ("v1.8 design system") defines the tokens every page
  now uses (`--ds-canvas`, `--ds-paper`, `--ds-ink`, `--ds-turquoise`… for color, `--f-ui` / `--f-serif` for type,
  `--r-*` radii, `--sp-*` spacing, `--e-*` elevation) and maps all earlier variables onto them. Add new styles at the
  end and use these tokens. Fonts are self-hosted in `public/fonts` (Inter, Bitter).
- **Navigation:** `NAV_GROUPS` in `src/journal.js`. "Material Builder" is `#materials?tab=studio` (and the editor,
  `#creative`); "Content Library" is `#materials?tab=library|bank|resources` (Photos is `resources&sub=media`).
- **Home request box:** `routeAsk()` in `src/journal.js` reads the request with simple rules (no AI) and opens Capture,
  the Builder (`request`, `research=1`), search (`SearchSheet initial`) or the Story Library (`#library?q=…&ask=1`).
- **Homepage photo:** `HomePhoto` in `src/studio/views.js` draws from the same `mediaItems()` as the Photos tab, keeps
  only approved items listed in `config/settings › homePhotoList` (`[{key, focus: {x, y}, by, at}]`, written by
  administrators from Photos), skips photos under 900 px wide, picks one per page load (stable while navigating;
  `localStorage abg-home-photo` avoids repeats), replaces a photo that fails to load, and falls back to the artwork.
  The composition is `MK.HomeArt` in `src/ui/marks.js`; the crop is computed from the photo's size and focal point,
  so it is never stretched.

### Material Builder chat, research and budget (v1.7)

- **Chat:** `src/studio/views.js` (`chatTurn`) sends each message through `refinePrompt` (`src/studio/compose.js`)
  with the last eight turns, then validates Claude's operations (`checkOps`: scope, staff edits, quotes, programs,
  figures) before applying them, rebalances pages, adds citation notes and saves a version. The conversation is
  `creative_materials.composition.chat` (last 80 messages), outside the document, so undo never removes it.
- **Research:** `src/studio/research.js` builds a privacy-safe request (topic, audience, purpose, public mission,
  pasted links; known first names are replaced) and posts it to the `studio` Edge Function, which runs Claude with
  Anthropic's `web_search` and `web_fetch` server tools and streams NDJSON progress lines for each real operation.
  The browser keeps only findings whose URL the research saw, marks a quote checked when the page text contains it,
  and adds them as `external` sources (ids `X1`, `X2`…). `citationOps` keeps one auto "Source notes" section in step
  with the citations. Web search must be enabled for the organization in the Anthropic Console.
- **Budget:** both `ai` and `studio` insert a `pending` row in `ai_usage` with an estimated cost, sum the month
  (including pending rows) and refuse with HTTP 402 `budget_reached` when it's over `ai_settings.monthly_budget`;
  afterwards the row is settled with the real tokens, searches and cost. If the tables don't exist the functions
  work as before. Settings › Brand & AI › AI usage & budget reads `ai_usage` (administrators only, by RLS).
- **Layouts:** variants live in `TYPES` (`src/studio/schema.js`) and are drawn in `src/studio/layout.js`; the same
  element list drives the preview, PDF, PowerPoint and Canva export, and the QA checks.

### Deleting materials (v1.6)

Deleting a material from any three-dot menu is recoverable and needs no database change: a Creative Studio material
gets a `{action: 'deleted', from}` entry in `history`, an older template material a `settings.deleted` note, and both
are set to `archived`, so they are hidden from the library, Home, search and the Studio, and never reused. Settings ›
Data & Privacy › Recently deleted materials restores them to their previous status. Drafts can be deleted for good
(automatically after 30 days); anything that was reviewed or approved stays in the records. Stories, figures and
reference documents a material used are never touched.

### Addresses

- **https://abg-impact.pages.dev**: the Hub (Cloudflare Pages project `abg-impact`, deployed from `main`).
- **https://abg-impact-journal.pages.dev**: the original project, kept so old links, bookmarks, printed QR codes and
  emailed sign-in links keep working. A small script at the top of `index.html` forwards any page on that host to the
  same page on abg-impact.pages.dev (`/app` becomes `/`). Both projects build from the same repository; the forward
  only runs on the old host. Delete the old project only once nothing points to it any more.
- Supabase › Authentication › URL Configuration lists both addresses (`/**`) as redirect URLs; the Site URL and the
  `SITE_URL` Edge Function secret are the new address.

### Custom domain (impact.artsbridgingthegap.org)

Needs ABG's approval and access to the DNS for artsbridgingthegap.org (currently managed with the website host).
1. Cloudflare Pages › the project › Custom domains › Set up a domain › `impact.artsbridgingthegap.org`.
2. Add the CNAME record Cloudflare shows (`impact` → `abg-impact.pages.dev`) at the DNS provider.
3. Supabase › Authentication › URL Configuration: set Site URL to `https://impact.artsbridgingthegap.org` and add it (with `/**`) to the redirect URLs. Keep the pages.dev address in the list during the switch.
4. Update the `SITE_URL` Edge Function secret, and Canva's redirect URL if Canva is used.
5. Send staff the new address; old links keep working on pages.dev.

## Backups and recovery

| What | How | Where it's kept |
|---|---|---|
| Database (all tables) | Supabase daily backups on paid plans (Pro keeps 7 days). Free plan has no automatic backups. | Supabase |
| Everything, portable | Hub › Reports & exports › **Full backup (ZIP)** (administrators): every table as JSON plus recordings and files | ABG's shared drive, monthly at minimum |
| Code | GitHub repository, tags for releases | GitHub |
| Deleted stories | Recently deleted, 30 days | `docs` table, `trash/` paths |

**Restoring.** A single deleted story: Settings › Data & Privacy › Recently deleted › Restore. A bad change to data:
restore from Supabase's daily backup (Database › Backups) or re-import rows from the full-backup JSON. A bad deploy:
Cloudflare Pages rollback. A lost Edge Function: redeploy from `supabase/functions/`.

## Testing

Automated end-to-end suites (Playwright against a production build with an in-memory fake Supabase) were run for
every change in this release; results are in `docs/TEST-RESULTS.md`. Unit tests in `tests/`: `node tests/<name>.test.mjs`;
the server functions: `deno run --allow-env --allow-net --allow-read --no-check tests/studio-function.test.ts`
(and `tests/ai-function.test.ts`), with Supabase and Anthropic simulated. They live outside this repository in the
consultant's workspace; adding them to the repository is on the roadmap.

## Maintenance

- **Monthly:** full backup; glance at Supabase usage and the Anthropic/Groq bills.
- **Each semester:** review administrators and active users; run `npm audit` and update dependencies (test exports after updating pdf-lib, pptxgenjs or pdfjs-dist).
- **When AI models change:** update `ANTHROPIC_MODEL` / `ANTHROPIC_MODEL_FAST` secrets; no code change is needed.
- **When the website changes a lot:** Materials › Brand & Resources › Official ABG Website › Refresh.
- **Supabase Free plan:** projects pause after a week of inactivity. Upgrade to Pro for production use.
