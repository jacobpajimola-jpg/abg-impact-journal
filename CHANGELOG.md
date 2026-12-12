# Changelog

All notable changes to the ABG Impact Hub. Versions follow `src/version.js`.

## 1.8.0 (December 2026)

A redesign of the whole Hub: a calmer, more intentional creative workspace that is clearly ABG's.

### Changed
- **One design system.** Warm canvas and paper surfaces, ink text, ABG turquoise for selection, focus and links, and
  orange, marigold and lilac only where they carry meaning. Editorial headings in the slab serif of ABG's own wordmark
  (Bitter), interface text in Inter (self-hosted). Fewer boxes, badges and colored cards: hierarchy comes from type,
  spacing and hairline dividers. The condensed all-caps headlines and per-page decorative blobs are gone; ABG's
  artistic marks now appear in a few chosen places (Home, the sidebar, empty states). Tokens are in
  `src/styles.css` (`--ds-*`, `--f-*`, `--r-*`, `--sp-*`); dark mode follows them.
- **Navigation** now reads Home, Impact Journal, Impact Insights, Material Builder, Content Library, and Settings &
  Privacy. Search (Ctrl/⌘ K) and notifications sit at the top of the sidebar; your account is at the bottom. Every
  old link still works.
- **Material Builder and Content Library are separate.** The Builder opens straight to "What would you like to
  create?" with the request first; type and creative direction are optional. The Content Library holds Materials,
  the Content Bank, Photos and Brand & Resources.
- **Home** greets you by name and time of day, with one box for anything you want to do. It reads the request and
  opens the right place: Capture a Story, the Material Builder (with the request filled in, and research on when you
  ask for research), search, or the Story Library's AI answers for questions about your data. Below: three starting
  points, Impact at a glance (stories captured, youth engaged, materials created, with Impact Insights' counting
  rules and no invented comparisons), and Continue where you left off (drafts, unfinished interviews, approvals).
- Impact Insights groups its headline figures in one panel; Capture a Story, Settings, the Story Library and the
  editor follow the same quieter style.

### Added
- **A photograph on Home that changes each time the Hub opens.** It comes from the existing Photos library (Brand
  Library photos that pass consent rules, approved Content Bank media and approved website photos) where an
  administrator has ticked **Allow homepage display**, and can be framed around a face with **Frame**. One photo per
  visit, never the same twice in a row when there's a choice; unapproved, revoked or deleted photos drop out at once;
  a photo that won't load is replaced; with none, Home shows an ABG artwork composition. No AI and no extra cost.

### Tests
- New `test-home2` suite (36 checks: photo selection, session and reload behavior, failures, aspect ratios and focal
  points, consent rules, admin and standard-user controls, request routing, glance figures, phone layout); all
  existing suites updated to the new navigation and passing.

## 1.7.0 (December 2026)

The Material Builder becomes a conversational, research-capable creative assistant.

### Added
- **Chat with the Material Builder.** The editor's first tab is now a conversation. Ask for anything the way you would
  ask a designer ("make the opening more emotional", "add a page about employee volunteering", "why did you choose
  this layout?") and Claude edits the material directly, then replies with what it changed, the steps it took and the
  version it saved. Follow-ups understand the earlier conversation. Questions get an answer without changes. Changes
  can target the whole document, the current page, a selected section or a selected element. Every change is a
  version you can undo or restore, and the conversation is saved with the material (undo never erases it).
- **Web research with citations (off by default).** Turn on the globe ("Research on"), ask for a study or statistic,
  or paste a link, and Claude searches the web and reads pages on ABG's server using Anthropic's web search and web
  fetch tools. The steps shown are the real operations ("Searched: …", "Read: …"). Only findings from pages the
  research actually saw are kept; a quote is marked checked only when it appears in the page text. Outside research
  is attributed in the text, listed in a **Source notes** block kept up to date automatically, and never presented
  as ABG's own results. Research requests carry the topic, audience, purpose, ABG's public description and pasted
  links only: never story text, student names or journal data.
- **Research when creating a material.** The same toggle on the Create screen; the progress list shows each step.
- **Sources panel by kind of evidence:** ABG metrics and stories, ABG website/documents/brand, external research
  (link, publisher, date, whether the quote was checked, and where it is used), and AI interpretation.
- **Seven new layouts:** Poster headline, Heading beside text, Program cards, Stat cards, Big numbers, Statement
  quote and Statement call to action. Claude now chooses structure freely (the material type is direction, not a
  template), and each new material gets a different design angle so repeated requests don't look alike.
- **AI usage & budget** (Settings › Brand & AI, administrators): this month's spending against a monthly budget
  (default $30), spending by feature, searches per research request, pages read per request, and whether research
  starts on. Every AI request is metered on the server; when the budget is reached, new AI requests stop with a clear
  message (recording, transcription and manual editing keep working).

### Server
- New Edge Function `studio` (research streaming, usage status) and `supabase/ai-usage.sql` (tables `ai_usage`,
  `ai_settings`). The `ai` function now records usage and enforces the budget; it works as before if the tables
  don't exist yet. A research request stops cleanly before Supabase's 150-second limit.

### Tests
- `tests/research.test.mjs` (privacy scrub, finding checks, citations), `tests/studio-function.test.ts` and
  `tests/ai-function.test.ts` (Deno, simulated Supabase and Anthropic: streaming, quote checks, costs, limits,
  budget refusal), plus a new end-to-end suite for the Builder (52 checks).

## 1.6.0 (December 2026)

Final audit before the handoff to ABG.

### Added
- **Capture a Story starts with one question: Who or what is this story about?** Student, Staff or Event, then a
  first name or the event's name, then the existing journal. The choice is shown at the top of the journal (with an
  edit button), drives the checklist and analysis, and is carried into review, so nothing is asked twice. Existing
  students or staff with the same first name are suggested; nobody is ever combined automatically.
- **Event stories.** An event is counted once however many stories describe it. Attendance comes only from a number
  stated in the story or entered by staff, is never estimated, uses the largest recorded figure (never the sum), and
  is never added to student counts. Impact Overview has a new Events card; Story Library and Impact filters have
  Event.
- **Complete material menus.** Every material card (Materials Library and Home) has Open, Continue refining, Rename,
  Duplicate, Export (Canva, editable PowerPoint, PDF), status changes and **Delete**, shown according to the
  material's status and your permissions, with the reason when something is unavailable.
- **Recoverable delete for materials.** A clear confirmation names the material and explains what happens. Deleted
  materials leave the library, Home, search and the Studio and can be restored from Settings › Data & Privacy ›
  Recently deleted materials. Stories, figures and reference documents are never affected.
- Materials Library: Clear filters and a count when filters are on.

### Removed
- **The Community section** (Community Submissions, Invite Contributors, Submission Review), the public Share Your
  Story page, the Community Story Portal preview, and Community as a story classification. `/share` now shows a short
  notice with ABG's website and a staff sign-in link. All community records are kept in the database and backups.

### Fixed
- Menus everywhere close on Escape (returning focus to their button), on an outside click and after an action; they
  move with the arrow keys, are drawn above the page so no card clips them, and flip to stay on screen. The Studio's
  Export menu previously ignored outside clicks and Escape; reference-document menus ignored Escape.
- Home "Needs your attention" and recent activity now include Creative Studio materials (they counted only older
  template materials).
- Event stories sent to the AI are described as events, never as "a student (no name)", and their recorded attendance
  counts as a supported figure.
- The capture header's edit button could be covered by the headline.
- The phone tab bar says Impact, like the sidebar.

## 1.5.1 (December 2026)

### Changed: the Hub opens at the root address
- The Hub is at `/` instead of `/app`, ready for the new address https://abg-impact.pages.dev. Older `/app` links,
  bookmarks and `/app#…` page links open the same page and are shown as `/` from then on.
- Visitors without a staff session see the sign-in page, which now links to Share Your Story (the separate landing
  page is retired). `/share` is unchanged.
- Canva and invitation defaults, the website reader's identification and the documentation use the new address.

## 1.5.0 (December 2026)

### Changed: Capture → Review → Save (→ Create)
- **Capture a Story starts at once.** "Every story matters." with a large Start recording button, pause, resume and
  finish, status and duration. No story type or name to choose first. Write instead, upload a recording, upload a
  transcript (.txt, .vtt or .srt; timings removed) and note supporting evidence are alongside. An optional About chip
  (Student, Staff or teaching artist, Program) is suggested from the transcript and can be changed.
- **Progressive transcription.** The recording is cut into segments of about 30 seconds on the same microphone stream;
  each is uploaded and transcribed in order while recording continues, so the transcript grows during the interview.
  This is not word-by-word live transcription. Segments that fail to upload or transcribe can be retried; all segments
  are kept with the story.
- **Live impact checklist** (`src/journal/checklist.js`). Built from the shared measurement framework in
  `src/core/shared.js` (outcome domains, the student metrics card, the staff card, program reach); no new metrics.
  Student, staff, program, update and general versions. States: Captured, Partially captured, Not mentioned, Not
  applicable, Needs confirmation. Each item expands to its definition and the transcript passage with its timestamp.
  A passage that isn't in the transcript word for word is dropped and the item becomes Needs confirmation. Optional
  suggestions; no percentages or required items; "Not every metric applies to every story. Continue speaking
  naturally." Checks are batched and debounced (one request at a time, the quick model tier), results are checked against
  the transcript as it is when they arrive, and a failed check never stops the recording.
- **Need guidance?** shows suggested questions and opens the existing guided interview, which is otherwise unchanged
  (also used from the student list and to resume guided drafts).
- **One review screen: "Let's bring it together."** Story summary (editable title and narrative; the original
  transcript kept separately), participant information, impact metrics, suggested improvements and consent. Sections
  that need attention open by themselves. Changes made by the full analysis to the live checklist are listed.
  Outcomes can be confirmed, edited, removed or reclassified (outcome area and evidence type); outcomes left unconfirmed
  are saved with the existing unconfirmed status and are not counted as confirmed. Follow-up questions are optional:
  answer by typing or recording (only the affected details are updated), mark not relevant, or leave them on the story.
- **Participants.** Possible existing participants with the same first name are shown with their stories: add to that
  record or create a new one. Nothing is merged automatically and saving waits for the choice. Details on file are
  reused. A similar story already on that record is flagged. Program-level stories aren't tied to a participant.
- **"Story captured."** The actual results (outcomes confirmed, saved as unconfirmed, participant record created or
  added to, program year, what is left to review) and four optional next steps: capture another, view the story,
  Impact Insights, create material.
- **Reliability.** Drafts (transcript, segments, checklist) autosave on the device and are offered, never reopened by
  themselves. Analysis failures keep everything and offer Try again or Save without analysis. Saving is idempotent
  (fixed ids, one save at a time) and success is shown only after the database write.
- Story updates (Add Story Update, follow-up tasks) open the same capture screen in update mode, with what's on file
  shown as on file.
- The analysis prompts ask follow-up questions only when the answer would materially change the record.

### Changed: Impact Journal ↔ Material Builder
- **Create material** on story pages and after saving: the four existing categories, checked with the Material
  Builder's own rule (approval, consent, minors, permitted uses per channel). Blocked stories show why and where to fix it.
- **Automatic retrieval.** "This program year" and "last program year" (July to June) set the period; approved,
  permitted stories carry their shareable outcomes; Impact Insights outcome-area counts (unique students, unconfirmed
  outcomes left out) are offered as figures. The outcomes figure given to outside materials leaves unconfirmed outcomes
  out; Impact Insights' own figures are unchanged.
- **Traceability.** Each material records the journal stories (with their update time) and figures it used. Reopening
  shows the as-of date and any story that has changed since, without changing the material. If a story it used can no
  longer be used outside ABG, a check blocks export until it is removed or re-approved.

## 1.4.0 (December 2026)

### Changed: the Hub's look (Expressive Editorial)
- **ABG's full palette and type across the app.** Electric Turquoise, Vibrant Magenta, Mural Blue, Golden Orange and
  Creative Purple, with Deep Aubergine, Warm Paper, Peach, Fresh Mint and Ink Black in support. Anton for headlines,
  Poppins SemiBold for headings and navigation, Poppins for text. A white canvas instead of cream; no gradients.
  Text on color meets WCAG AA contrast.
- **Artistic element library** (`src/ui/marks.js`): brush strokes, loops, organic shapes, splatters, arrows, expressive
  marks, scribbles, torn paper and wave bands, drawn as flat vectors in the palette. Each part of the Hub has its own
  composition (Home hero, Studio, page corners, empty states, the sidebar), all decorative and never behind text.
- **Sidebar**: the official palette logo with "ABG Impact Hub", Home, Materials, Stories, Impact, Community and Settings,
  each with its own color when active. It collapses to icons (remembered on the device).
- **Home**: "Art changes everything." with an organic color composition; Create Material, Capture a Story and Explore the
  Library as solid color fields, each with its own artwork; metrics, recent stories, items needing attention and "Your
  creative work" with real document previews are kept.
- **Material Builder**: "Let's create something." Four distinctive material cards, one description field with "Add a
  reference", live detection of the type and page count from the description, an optional creative direction shown as
  three previews (ABG Signature by default), a summary of style, length and sources, and a single Create action.
- **Editing workspace**: page thumbnails on the left (select, move earlier or later, remove, add), a large preview in the
  center with zoom, page navigation and full screen, and three tabs on the right. Refine ("Make it yours.") applies to the
  whole document, the page in view, the selected section or the selected element; Design holds the creative direction,
  editing tools, the selected section's layout and the page's sections; Details holds checks, sources, versions and notes.
  The top bar has Back to Materials, the editable title, save status, undo and redo, Preview and Export.
- **Materials Library** cards sit on colored stages like a portfolio; the same identity carries through Stories, Impact,
  Community, Settings, sheets, toasts and empty states, in light and dark themes.

### Changed: generated materials
- **Three creative directions that look clearly different**, in the full palette: Professional (white paper, black type,
  turquoise accents, no artwork), ABG Signature (peach paper, aubergine type, turquoise brush underlines, organic color
  shapes and squiggles) and Bold & Expressive (fresh mint paper, outlined display headlines, orange panels, larger organic
  color fields and expressive marks). Organic shapes are placed only where they clear every piece of content, and they
  export as editable vector shapes in PowerPoint and PDF.
- Materials made before 1.4 keep their original colors, so approved materials look exactly as they were approved.

## 1.3.0 (December 2026)

### Added
- **Exact page and slide counts.** A requested length ("a five-page packet", "a ten-slide deck") is now a target, not a
  ceiling. The composer plans the document page by page (each page with its own purpose), the Studio chooses the page
  breaks from the measured layout, adds content from Claude or from ABG's own sources when there is too little, condenses
  or leaves out the least essential sections when there is too much, and counts the rendered pages again before showing
  the draft. Preview, saved document and exports share the same page breaks.
- When no length is given, the Studio chooses one (one-pagers stay one page; reports and packets 4–6 pages; decks 8 slides).
- **New generation instructions** for each material (purpose, readers, story, hierarchy, density, photography, page plan,
  ABG identity and accuracy rules), and better reading of short, conversational requests.
- **Length control** in the editor's Document panel; refinements like "shorten this to three pages", "expand into a
  six-page packet" or "add another page about our partnerships" change the structure and hold the new count.
- Refinement guidance for "more visually expressive", "less crowded", "like our Impact Report", "replace this photo" and
  "more personal"; a creative direction change brings its whole look.
- **Simpler export menu**: Edit in Canva, Download PowerPoint, Download PDF. Edit in Canva opens the new design directly in
  a Canva tab, and an administrator can connect Canva from the same flow; the download is a fallback.

### Fixed
- A requested page count was only used as a maximum and the composer was always told "2–4 pages", so a five-page request
  could come back as two pages.
- Quality checks report a page count that differs from the request and pages that are mostly empty.

## 1.2.0 (December 2026)

### Added
- **Editable exports on every generated material.** The Export menu in the Creative Studio (and the Materials Library menu)
  offers three editable options plus a flat PNG:
  - **Edit in Canva**: builds the editable PowerPoint and sends it to Canva's Design Import API through the `canva` Edge
    Function, into the ABG Canva account connected in Settings, then opens the new design in Canva's editor. When Canva isn't
    deployed, set up or connected, it offers the same Canva-ready file with step-by-step import instructions.
  - **Download Editable PowerPoint (.pptx)**: every text box, shape, brush stroke, photo, tint and frame is its own native
    object in the original stacking order, with readable layer names, alt text, adjustable photo crops, exact line spacing and
    the same line breaks as the Studio.
  - **Download Editable PDF (.pdf)**: live text in embedded fonts that carry the full Latin character set (so Acrobat can retype
    it in the same font), letter spacing kept, vector shapes, photos as separate full-resolution images, document metadata.
  - "What stays editable" explains each format and its known limits.
- Template materials with a generated PowerPoint can also be sent to Canva.
- The `canva` Edge Function gains `import` and `import_job` (Design Import API). Redeploy the function to use Edit in Canva.

### Fixed
- PowerPoint exports: photos keep the Studio's crop (focus point) instead of a centered crop; text sits at the same baseline
  as the PDF (it was up to 0.2 em off); angled bars keep their shape; diagonal lines keep their direction; photo tints are exported.
- PDF exports: tracked (letter-spaced) labels are drawn with their spacing; the outline pass of outlined lettering no longer
  makes copied text read twice in Acrobat.

## 1.1.0 (December 2026)

### Added
- **ABG creative identity in the Creative Studio**, drawn from ABG's Giving Tuesday campaign: warm peach and cream paper,
  deep purple type, mint, sky blue, pink and mauve accents, Poppins headlines with the Impact Report's Lato for reading text,
  occasional outlined lettering, hand-drawn squiggles framing the page, painted underlines, and edge-to-edge photo strips.
- **Creative direction** (optional): Professional, ABG Signature (default) and Bold & Expressive, on the creation screen and in
  the editor's Colors and type panel. Intensity adapts to the material: one-pagers most expressive, partnership packets most restrained.
- Quality checks: decorative motifs never touch text, photos or the logo; outlined lettering is checked by its outline's
  contrast; the official wordmark must open every material. Bold steps down to Signature-sized type before cutting content.
- Campaign palette and direction in the built-in brand guide (Brand Library).

### Changed
- PowerPoint exports show outlined headlines in solid deep purple (some slide apps don't draw text outlines); PDF and PNG keep the outline.
- Materials created before 1.1 keep their original look.

## 1.0.0 (December 2026)

First production release. See `docs/RELEASE-NOTES-1.0.md` for the full notes.

### Added
- Browser Back/Forward, bookmarkable page addresses and page titles.
- Help & Resources: searchable answers, metric definitions, privacy and AI-use disclosure; skippable welcome tour.
- Recently deleted: deleted stories can be restored by an administrator for 30 days.
- Settings in five areas: My Profile, Organization, Team & Access, Brand & AI, Data & Privacy. Log out on all devices.
- Home: personal greeting, recent stories, items needing attention.
- Search covers reference documents and help topics.
- Branded 404 page, recovery screen for page errors, footer with version and copyright.
- Creative Studio (December 3): natural-language material creation, editable documents, layout checks, versions.
- Artistic Editorial Minimalism visual design (December 3–7).
- `supabase/v1-hardening.sql`: only administrators can delete stories; Recently deleted is admin-only.

### Changed
- Content Bank and Brand Library moved into Materials; Pilot Results into Impact.
- Main app download reduced from about 906 KB to about 394 KB (gzipped): PDF tools load when first needed.
- "Impact Journal" product naming replaced by "ABG Impact Hub" (the story log is still the Impact Journal).
- Strict-Transport-Security header added.

## 0.9 (November–early December 2026)

Pre-release development: story capture and review, Impact Insights, Share Your Story portal, Impact Materials templates,
Brand Library, Canva integration, Content Bank, Pilot Results.
