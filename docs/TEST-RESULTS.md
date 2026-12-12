# 1.8.0: Redesign

Run December 12, 2026, on a production build with the in-memory Supabase stand-in and illustrative data.

| Suite | Checks | Result |
|---|---|---|
| Home and homepage photo (`test-home2`, new) | 36 | Pass |
| Home, Settings, Materials, Library, Creative Studio/Builder, Builder chat, Audit, References, Impact, Stories, Capture, Pathway | 10 + 56 + 26 + 19 + 101 + 52 + 59 + 42 + 37 + 122 + 102 + 44 | Pass |
| Unit tests (`tests/*.test.mjs`) and server functions (Deno) | all | Pass |

Checked by eye at 1440 px (light and dark), 820 px tablet and 390 px phone; before-and-after screenshots of each major
page were captured. Not covered: real ABG photographs on Home (the tests use synthetic images).

# 1.7.0: Material Builder chat, research and budget

Run December 12, 2026, against a production build with the in-memory Supabase stand-in, canned Claude replies, a
simulated research stream (example.org pages) and illustrative journal data. No real participant records were used.

| Suite | Checks | Result | What it covers |
|---|---|---|---|
| Material Builder (`test-builder`, new) | 52 | Pass | Create with research on: one research request with no student names; only the finding from a page actually read kept, quote checked; citation and auto Source notes; the seven new layouts kept and laid out with no errors; Sources panel groups (ABG, external with link/publisher/date/check/used-in, AI interpretation); PDF and PowerPoint export. Chat: direct edit with steps and version, conversation saved, follow-up sees earlier turns, a question changes nothing, "find a study" triggers research and shows the real steps, researched figure attributed, undo keeps the conversation, conversation there after reopening; budget reached stops chat and research with a clear message; each new layout offered in the Design tab; Settings › AI usage & budget shows spending by feature and saves budget and research default |
| Server functions (`tests/studio-function.test.ts`, `tests/ai-function.test.ts`, Deno) | 15 + 6 | Pass | Signed-out refusal; status; NDJSON progress one line per real search/page read; quote checked against read page text; searches counted; cost at list prices; administrator limits passed to the tools; only http(s) links; pending reservation then settlement; over budget refused before Claude is called and the reservation released; network failure releases it; works without the usage tables |
| Research unit tests (`tests/research.test.mjs`) | 18 | Pass | When research runs, privacy scrub, request contents, finding checks, sources, prompt rules, citations added, kept stable and removed |
| Existing suites | 101 + 56 + 13 + 122 + 102 + 19 + 37 + 44 + 59 + 42 + 25 | Pass | Creative Studio, Settings, Home, Stories, Capture, Library, Impact, Pathway, Audit, References, Materials: no regressions |

Not verified here: research against the live web (needs web search enabled in the Anthropic Console and the `studio`
function deployed) and the quality of Claude's real edits and research. Check one research request after deploying.

# 1.5.0: Capture → Review → Save and the Material Builder connection

Run December 9, 2026, against a production build with the in-memory Supabase stand-in, invented test data marked
"(test)", and canned Claude and Whisper replies. No real participant records or live statistics were touched.

| Suite | Checks | Result | What it covers |
|---|---|---|---|
| Capture a Story (`test-capture`, new) | 89 | Pass | Real ~34-second recording with Chromium's fake microphone: start, pause (timer stops), resume, a segment transcribed while still recording, finish; live checklist batching (one request at a time, quick tier), context suggestion, excerpts with timestamps, invented excerpts downgraded to Needs confirmation, unknown items ignored, suggestions; checklist failure is non-blocking; staff and program checklists; .vtt upload; evidence notes; autosave and resume after reload; analysis failure with retry; review sections A–E, checklist diff, existing-participant match blocking save until chosen, answer and dismiss optional questions, confirm, double-click save makes one story, unconfirmed outcomes saved as unconfirmed, no duplicate participant, entries with transcript and both segments; Story captured results; Create material blocked and allowed (same rule as the builder); update mode; guided interview still opens; phone layout |
| Material Builder retrieval (`test-pathway`, new) | 44 | Pass | The four acceptance prompts with Claude and the website offline: category, page count (the deck reached 6 of 7 slides and says why: not enough approved source material without Claude or the website), journal sources recorded, no unapproved, minor-without-permission or demo stories, "this program year" read as 2026–27, unique-student, staff and outcome figures matching Impact Insights' rules with unconfirmed outcomes left out; after a used story is set back to internal, the reopened material reports it and export is blocked |
| Checklist unit tests (`tests/checklist.test.mjs`) | 35 | Pass | Item sets per context, reply validation, stale-excerpt handling, final checklist, diff, program reach |
| Existing suites | 98 + 56 + 122 + 42 + 37 + 19 + 25 + 6 | Pass | Creative Studio, Settings, Stories, References, Impact Insights, Library, Materials, Home: no regressions |
| Node and export checks | 42 + 10 + 3 + 16 + 183 | Pass | Page fitting, refinement page counts, one-pager, Canva import, PDF/PNG/PowerPoint export fidelity |

Not verified here: transcription and checklist quality with the real Claude and Whisper services, recording on iOS Safari
and Android Chrome hardware, and the community portal end to end (its code is unchanged; the public pages load without errors).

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
