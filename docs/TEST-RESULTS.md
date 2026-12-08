# ABG Impact Hub v1.0: Test Results

Run December 8, 2026, against a production build of commit `13118da` and later, using Playwright (Chromium) with an
in-memory stand-in for Supabase and illustrative data (no real student records). Each suite runs the real interface:
clicking, typing, exporting, and checking the result.

**Result: 8 suites, 382 checks passed, 0 failed, no page errors.**

| Suite | Checks | Result | What it covers |
|---|---|---|---|
| Settings and navigation (`test-settings`) | 55 | Pass | Five Settings areas, one at a time; profile save; theme; organization lists; invitations through the admin function; Brand & AI; Data & Privacy; keyboard tab navigation; profile menu and portal switch; relocated Content Bank, Brand Library, Pilot Results; old links; search across pages and help; Back/Forward and URLs; page titles; Help search; footer version; **delete a story and restore it from Recently deleted**; branded 404; standard user sees no administrative controls; tablet and phone overflow |
| Home (`test-home`) | 6 | Pass | Action cards, Impact at a Glance counts, live document previews, opening a material |
| Creative Studio (`test-creative`) | 79 | Pass | Website reading (robots.txt, exclusions, conflicts), request interpretation, generation, layout QA (overlaps, clipping, overflow), editing, undo, versions, AI refinement that respects staff edits and skips unsupported figures, approval, **PDF / PNG / PowerPoint export matching the editor**, deck generation, phone layout |
| Materials (`test-materials`) | 22 | Pass | Library, templates, Content Bank, Brand Library import, Pilot Results |
| Impact Insights (`test-impact`) | 37 | Pass | Unique-student counting (staff and older stories excluded, linked accounts counted once), filters, definitions, records behind each figure, program comparison, evidence types, period carried into material requests, empty states, tablet and phone overflow |
| Reference library (`test-references`) | 42 | Pass | Upload, categorization, processing status, permissions, AI-use labels, search, use in generation |
| Stories (`test-story`) | 122 | Pass | Story page on desktop and phone: evidence, unknown values never shown as zero, follow-ups, privacy and approval, adapt for audience, opening the Studio with a story |
| Library (`test-library`) | 19 | Pass | Story library filters and search |

## Data-integrity checks included

- Each young person is counted once per period, however many stories mention them; staff are never counted as students.
- Demo stories, test submissions and unapproved stories are excluded from totals and exports.
- Unknown values are shown as unknown, never as zero.
- Every figure in Impact Insights opens to the stories behind it.
- Generated materials only use verified figures, keep their sources, and the AI's unsupported figures are rejected.

## Not covered by automated tests (manual or blocked)

| Area | Why | How to check |
|---|---|---|
| Real email delivery (invitations, sign-in codes) | Needs the live Supabase project | Invite a second address after go-live |
| Live AI, transcription and voice calls | Tests use recorded stand-ins to avoid cost and real data | One interview and one material after each key change |
| Expired sessions, slow networks | Partially simulated; not exhaustive | Covered by friendly error messages; spot-check on a phone |
| Multiple simultaneous editors | Not simulated | Last save wins per document; the Studio autosaves |
| Branded email templates | Not yet applied in the dashboard | Send a test after pasting |

The suites live in the consultant's workspace (outside this repository); moving them into the repository is on the roadmap.
