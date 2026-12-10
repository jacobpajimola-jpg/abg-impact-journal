# ABG Impact Journal

A private, interview-style impact journal for Arts Bridging the Gap. Kyle enters a student's first name, records the student's story, answers a few AI follow-up questions, and gets a Student Impact Report with supporting evidence, a timeline, and stakeholder-ready versions.

**How it runs**

| Piece | Service | Cost |
|---|---|---|
| Website | Cloudflare Pages | Free |
| Sign-in, database, recordings | Supabase (free plan) | Free |
| Transcription | Groq Whisper (free tier) | Free |
| Interview questions and impact reports | Anthropic Claude API | Pay per use, about 10 to 15 cents per story |

Secret keys live only in Supabase Edge Function secrets. The browser only ever sees the Supabase URL and its public anon key, and the database only answers signed-in, invited users.

---

## Documentation

The v1.0 handoff package is in `docs/`: quick-start and administrator guides, technical documentation, operating costs, ownership and maintenance, security review, test results, demo script, roadmap, release notes and the production-readiness checklist. Changes are listed in `CHANGELOG.md`.

## Launch checklist (about 20 minutes)

You need the accounts from Part 1: GitHub, Anthropic Console (with credits and a spend limit), Groq, Supabase (project created), and Cloudflare.

### 1. Set up the database and recording storage
1. Open your Supabase project, then **SQL Editor** > **New query**.
2. Paste the entire contents of [`supabase/setup.sql`](supabase/setup.sql) and press **Run**. It should say "Success. No rows returned."

### 2. Lock sign-in to invited people only
1. **Authentication** > **Sign In / Providers** (called **Providers** on some dashboards).
2. Turn **off** "Allow new users to sign up". Leave **Email** enabled.

### 3. Add the two secret keys
1. **Edge Functions** > **Secrets** (or **Project Settings** > **Edge Functions**).
2. Add `ANTHROPIC_API_KEY` with your Anthropic key.
3. Add `GROQ_API_KEY` with your Groq key.

### 4. Create the two server functions
For each function: **Edge Functions** > **Deploy a new function** > **Via Editor**.
1. Name it exactly `ai`. Replace the sample code with all of [`supabase/functions/ai/index.ts`](supabase/functions/ai/index.ts). Deploy.
2. Name it exactly `transcribe`. Replace the sample code with all of [`supabase/functions/transcribe/index.ts`](supabase/functions/transcribe/index.ts). Deploy.
3. Each function checks that the caller is signed in. If calls fail with 401 errors, turn **off** "Verify JWT with legacy secret" for that function; the function's own check still protects it.

### 5. Put the website online
1. In Supabase, open **Project Settings** > **API** (or **API Keys**) and copy the **Project URL** and the **anon / publishable** key. Do not use the service_role or secret key here.
2. In Cloudflare: **Workers & Pages** > **Create** > **Pages** > **Connect to Git** > choose this repository.
3. Build settings: Framework preset **Vite**, Build command `npm run build`, Output directory `dist`.
4. Under **Environment variables**, add:
   - `VITE_SUPABASE_URL` = the Project URL
   - `VITE_SUPABASE_ANON_KEY` = the anon / publishable key
5. **Save and Deploy**. When it finishes you get a link like `https://abg-impact.pages.dev` (the project name becomes the address).

### 6. Connect sign-in links to the website
1. In Supabase: **Authentication** > **URL Configuration**.
2. Set **Site URL** to your Cloudflare link, and add the same link under **Redirect URLs**.

### 7. Invite people
1. **Authentication** > **Users** > **Invite user**. Invite yourself first, then Kyle.
2. The invited person taps **Accept the invitation** in the email. That's the only setup: the journal opens and stays signed in on that device.

### How staying signed in works
- After someone accepts their invitation (or signs in once on a new device), that browser stays signed in through refreshes, restarts, and weeks away. Opening the journal link goes straight to the Overview.
- Supabase refreshes the session automatically. A copy of the long-term sign-in token is also kept in a secure, HttpOnly cookie on the journal's own domain (`functions/api/session.js`, a Cloudflare Pages Function). If the browser clears the site's saved data, which Safari does after about a week without a visit, the journal quietly restores the session from that cookie.
- The cookie function reads the existing `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` Pages variables, so there is nothing extra to set.
- **Log out** asks for confirmation and signs out only that device. Other devices stay signed in.
- If a device has no valid sign-in (a new phone, the home-screen app on iPhone, after logging out, or after access was removed), the journal asks for an email address and emails a 6-digit sign-in code and a link. Typing the code (in the app or the browser), or tapping the link in the same email, signs that device in. No passwords.
- To remove someone's access, delete them under **Authentication** > **Users**. Their devices are signed out within the hour.

### Sign-in codes (email OTP) and links
Sign-in is passwordless and invitation-only, handled entirely by Supabase Auth. One email carries a **6-digit code** and a **sign-in link**; either signs into the same account. The code is checked by Supabase, not by the journal: it expires after 10 minutes, works once, and verification is rate limited. Sending uses `shouldCreateUser: false`, so an email address that an administrator never invited can't get in. In the installed home-screen app the code comes first, because a link would open the web browser (and sign in there) instead of the app. The sign-in screen offers **Verify & Sign In**, **Resend code** (once a minute), **Use Email Link Instead** and **Change email**.

**Supabase settings** (Authentication > Sign In / Providers > Email):
- **Email OTP length:** 6
- **Email OTP expiration:** 600 seconds (10 minutes; this also limits the link)

Rate limits (Authentication > Rate Limits) stay at Supabase's defaults or stricter: emails per hour (through the custom SMTP sender) and OTP verifications per 5 minutes per IP.

**Email templates** (Authentication > Emails > Templates). Each template that signs someone in shows both the code and the link:

**Magic Link** (sign in):
```html
<h2>Sign in to the ABG Impact Journal</h2>
<p>Your 6-digit sign-in code is:</p>
<p style="font-size:30px;font-weight:bold;letter-spacing:8px">{{ .Token }}</p>
<p>Enter this code on the sign-in screen, in the app or the website.</p>
<p>Or <a href="{{ .ConfirmationURL }}">tap here to sign in</a> on the device and browser you use for the journal.</p>
<p>The code and the link expire in 10 minutes and work once. If you didn't try to sign in, you can ignore this email.</p>
```

**Invite user** (first sign-in for someone an administrator invited):
```html
<h2>You're invited to the ABG Impact Journal</h2>
<p>Arts Bridging the Gap has invited you to the Impact Journal, where staff record student stories.</p>
<p><a href="{{ .ConfirmationURL }}">Accept the invitation</a></p>
<p>Using the installed app, or reading this on another device? Open the journal, enter this email address, and type this code:</p>
<p style="font-size:30px;font-weight:bold;letter-spacing:8px">{{ .Token }}</p>
<p>After that, the journal stays signed in on that device. If this code has expired, enter your email on the sign-in screen and we'll send a new one.</p>
```

**Confirm signup** (Supabase uses this for an invited person who signs in before accepting): same as Magic Link, with the heading "Confirm your email for the ABG Impact Journal".

Supabase's built-in email sender allows only a few emails per hour, so this project sends through Brevo (custom SMTP). If someone sees a "sent very recently" message, wait a minute.

---

## Two portals: internal journal and Share Your Story

One site, one database, two experiences:

| Address | Who | What |
|---|---|---|
| `/` | Everyone | Landing page with **Share Your Story** and **Staff Sign In**. Signed-in staff go straight to the journal (or, for an authorized consultant, back to Preview Mode if that was the last portal they switched to). |
| `/` | Invited staff (Kyle, ABG staff, consultants) | The Impact Hub. Visitors without a session see the sign-in page, which links to Share Your Story. Older `/app` links still open the Hub. |
| `/share` | Students, alumni, staff, parents, volunteers, friends | The public **Community Portal**. No account. It never signs anyone in and can't reach the journal. |

**Design.** The community portal uses the staff dashboard's design tokens from `src/styles.css` (cream background, navy headings, ABG purple primary buttons, teal secondary accents, warm gray borders) and the same palette illustration (`src/ui/art.js`). It is always light: the device's dark mode never applies (`color-scheme: light`, no dark rules in `src/community.css`).

**Community Portal flow:** Welcome → how you're connected to ABG (and whether you're 18 or older) → your own experience or one you witnessed → a little about you (optional; staff are asked whether they were an ABG student first) → talk or type → a short AI interview → review your story (edit it, untick anything wrong, choose whether ABG may ever share it publicly) → submitted. Contributors get a **private link** (`/share#s=…`) to check the status, answer ABG's questions, correct their story or ask for its removal.

**Security model**
- Contributors never get a Supabase account. Everything they do goes through the `community` Edge Function, which checks a long random private token per submission. Only a SHA-256 hash of each token is stored, and tokens live in the URL fragment, which browsers never send to servers.
- The function builds every AI prompt itself, so it can't be used as a general AI proxy. Limits: 6 new stories per connection per hour (connections stored only as hashes), about 7 follow-up questions, 24 AI calls per story.
- The database (`supabase/community.sql`) lets signed-in active staff **read** submitted stories (never unfinished drafts); only **administrators** can review, change or delete them. Nobody can insert submissions except the function. Every status or review change is logged in `submission_events` by a database trigger.
- **Minors:** anyone under 18 can only take part through a personal invitation that an administrator created after recording a parent or guardian's permission. This is enforced on the server, not just hidden in the page. Stories by or about minors are never shared publicly with names.
- **Voice:** contributors must agree to recording first. Audio is transcribed by Groq and immediately discarded; only the text is kept.
- **Preview Mode (portal switching):** accounts listed in `public.portal_preview_users` (seeded in `supabase/community.sql` with the consultant's address) who are also active administrators see the portal switch in the profile menu and in **Settings › My Profile** and can switch to `/share` without signing out. The journal shows the section only when `public.can_preview_portal()` returns true, and the community function re-checks the person's real Supabase sign-in, the list and the admin role before it accepts a test story. Test submissions are marked `is_test` by the server only (a database trigger blocks changing it from the browser), appear under Community Submissions › Test submissions, become journal stories labeled Test if approved, and are excluded from every count, chart, comparison and export. The browser can't read or change the preview list. To add someone, insert their email into `portal_preview_users` in the SQL Editor.
- **Retention:** unfinished drafts are deleted after 14 days, rejected submissions after 180 days, and test submissions after 30 days. A contributor's removal request withdraws an approved story from all reporting at once; an administrator then deletes it. Administrators can delete any submission at any time.

**Inside the journal**
- **Community Submissions** (review queue): pending review, needs clarification, approved for internal reporting, rejected / excluded, removal requested. Open a submission to read the transcript, check the outcomes Claude extracted (same model as Kyle's interviews), fix the story type, then approve, ask the contributor a question (they see it on their private link), or exclude it (for example as a duplicate). Pending submissions never count in Impact Insights; approval creates an ordinary journal story labeled with its source. Public sharing stays a separate decision.
- **Evidence classes:** self-reported (someone's own experience), staff-observed (an ABG staff member saw it), community-observed (a parent, teacher, volunteer or supporter witnessed it), independently verified (checked against a record) and unconfirmed. A community account is never staff-observed or verified on arrival.
- **Evidence & Verification** (formerly Source Comparison): lists possible matches between accounts (a shared first name, plus program or school), shows two accounts side by side by impact area, and lets Claude suggest whether they're consistent, complementary, conflicting or insufficient. Only an administrator links them, after confirming it's the same person. Linking gives both stories one participant record, so the person is counted once; unlinking restores the original records. Conflicting accounts stay visible.
- **Impact Insights** is three pages that share one filter toolbar (story type, program, school and reporting period, with source, contributor, evidence type, verification, grade level and outcome area under More filters). Filters and period are remembered on the device and apply to all three pages; Reset filters clears them.
  - **Impact Overview:** headline figures with definitions, students with outcomes by area, evidence completeness, records needing attention, featured stories, and **Create Impact Report**, which opens the Creative Studio with the same period and program (other filters go in as instructions).
  - **Program Analytics:** participation by program, a program comparison table, outcomes by program, educational milestones, documentation by program year (only when there are at least two years), student development, staff and employment impact, themes and long-term outcomes.
  - **Evidence & Verification:** outcome records by evidence type, completeness and what's missing, evidence by outcome area, linked accounts and possible matches, community perspectives, verification follow-up, verified program figures, and the counting methods.
  - Outcome areas use their category colors; evidence types use a separate dark-to-light scale from independently verified to unconfirmed, so the two are never confused. Every figure shows its denominator and opens the stories behind it.
- **Invite Contributors:** the community link, a QR code (also downloadable), a ready-made message, and personal invitation links (shown once, stored only as a hash, limited uses and expiry). Only administrators can record guardian permission on an invitation.

**Setup for the Community Portal** (once)
1. Supabase > SQL Editor: run `supabase/community.sql` (after `admin-roles.sql`). It is safe to run again; re-run it after updates (the Preview Mode update added `is_test`, `test_by`, `portal_preview_users` and `can_preview_portal()`).
2. Supabase > Edge Functions: create a function named `community` from `supabase/functions/community/index.ts` and turn **Verify JWT off** (the public calls it without signing in; it checks its own tokens). It uses the same `ANTHROPIC_API_KEY` and `GROQ_API_KEY` secrets as the `ai` and `transcribe` functions.
3. `index.ts` is generated: edit `handler.ts`, `entry.ts` or `src/core/shared.js`, then run `node scripts/build-community.mjs`.
4. Cloudflare Pages serves the app for `/`, `/share` (and old `/app` links) automatically (single-page app fallback). Don't add a `_redirects` rule to `/index.html`: Cloudflare turns it into a redirect to `/`.

## How a story becomes evidence

**Interview (five stages).** Kyle tells the story in his own words first. Then about four to six follow-up questions, one at a time, fill only what's missing: (1) background and ABG involvement, (2) the most meaningful changes, (3) supporting evidence, (4) ABG's contribution, (5) current progress and follow-up. For each outcome the interviewer tracks the starting point, what changed, when, how Kyle knows, and ABG's possible role, and it asks about the most important gap. It never asks for records or diagnoses and never assumes causes.

**Two outputs.** A student impact story (narrative), and a structured impact record: one entry per outcome with category, description, initial and current condition, supporting observation, evidence source and type, numbers and units, timeframe, ABG program or activity, ABG's possible contribution, and open questions. Unknown fields stay empty (exported as `null` in the structured records JSON).

**Evidence types.** Verified by documentation (only when staff checked a document), directly observed by staff, reported by the student or a third party, or unconfirmed or inferred. A confident account is never treated as verified on its own.

**Brief review.** Before saving, Kyle sees the story and the outcomes found. He can fix the text, remove unsupported outcomes, and answer "How do you know?" for each. Planned outcomes are kept separate and become follow-up reminders. Everything else is under "All details".

**Impact Insights.** Impact overview, outcome analysis by area, evidence quality, and the stories behind every number (select any figure). Students are deduplicated; each figure states its denominator; the reporting period is by date recorded; "How these numbers are counted" spells out the rules.

**Stakeholder report.** Reports and exports > Stakeholder report builds an executive summary, key findings, outcomes by area, selected stories, evidence types and limitations from the records. External use includes approved stories only, with the privacy rules applied.

**Two story types.** Capture a Story starts by asking which kind of story it is: a **Student Impact Story** (unchanged) or a **Staff Impact Story**, about how ABG has shaped someone's employment, professional development, career, personal growth and community involvement. "Former ABG student" is a background attribute of a staff story, not a third type. Stories saved before this existed have no `storyType` and are read as student stories, so nothing older changes and no database migration is needed.

**Staff Impact Stories.** A short intake (first name required; current or former, role, start year, employment type, and "Was this staff member previously an ABG student?" with the student years and programs shown only for Yes) feeds a dedicated interview: background, employment, professional development, personal and community impact, long-term outcomes. It never asks for intake details again, distinguishes paid work from volunteering, stipends and internships, avoids financial and sensitive questions, and for a former student weaves in the move from participant to staff. "Unknown" is never treated as a former student. The analysis writes an impact narrative, key outcomes, a **staff impact card** (19 fields, each with its certainty and the supporting quote; blank means not documented, never "no"), the student-to-staff journey (only supported stages), stakeholder relevance for donors, grants, schools, community reporting and consulting deliverables, and quotes. The same person can have several stories; they're kept on one staff record and counted once. Linking a staff story to the same person's Student Impact story is done by a person from the story page, with a confirmation; it's never automatic or based on a first name.

**Staff & Employment Impact.** A section of Impact Insights: staff documented (unique people), paid opportunities documented, employment duration (only stated durations), career advancement, professional development, retention and later employment, the Student → Staff → Mentor / Professional pathway, and staff success stories, each clickable to the stories behind it. Every figure describes the people documented in the journal, not all ABG employees or every job ABG has created. Exports include a one-row-per-person staff CSV, the story type in the stories CSV, and a `staff` block (nulls for unknowns) in the structured records JSON.

**Administrators and users.** Two roles: **Admin** (invite and manage users, change roles, application settings, demo data, plus everything else) and **Standard user** (record, review, edit and export stories, Impact Insights). Roles live in the server-side `user_roles` table, keyed by authenticated email, and only the `admin` Edge Function changes them after checking that the caller is an admin. Admins use **Settings > Manage Users** to invite people (secure email invitation), change roles, resend invitations, deactivate or reactivate, and remove access; every change is recorded and shown under Recent activity. Nobody can change their own role or remove themselves, and the last active admin can't be demoted, deactivated or removed. Setup: run `supabase/admin-roles.sql` once (creates the tables and access rules and makes the five initial admins), and deploy `supabase/functions/admin` with "Verify JWT" turned off (the function checks the sign-in itself).

## Demo stories (fictional)

The first time an editor opens the journal, it adds eight fictional demo stories: six students (Michelangelo, Leonardo, Vincent, Frida, Pablo and Georgia) and two staff members (Diego, a former student who became lead teaching artist, and Mary, a teaching artist who went on to full-time teaching), all named after famous artists, so the Overview, Story Library and Impact Insights have something to explore. They live in `src/demoData.js` and go through the same steps as a real interview: transcript, analysis, review and save.

- Every demo record is marked `demo: true` and labeled **Demo** in the app. The students, schools, programs and outcomes are invented.
- Demo stories are **left out of reports and exports** by default. Settings > Demo Stories (or the notice on Reports and exports) can include them, marked "[DEMO, fictional]".
- Settings > Demo Stories can hide them everywhere, remove them all in one step, or load them again. Removing them never touches real stories.
- Real interviews never match a demo student or suggest linking to a demo story.

---

## Natural voice for interview questions
The app can read each interview question aloud. By default it uses a natural voice from Groq (Orpheus), with the same `GROQ_API_KEY` used for transcription, so no new account is needed. It costs about $22 per million characters, which works out to a dollar or two a semester. If the natural voice can't be reached, the app falls back to the device's built-in voice. Kyle can switch voices or turn the voice off in Settings.
1. Deploy the `speak` function from [`supabase/functions/speak/index.ts`](supabase/functions/speak/index.ts) the same way as the other two, with "Verify JWT" off.
2. If Groq asks you to accept terms for the Orpheus model, accept them once in the Groq console playground.
3. Optional: to use Google Cloud Text-to-Speech instead, set the secrets `TTS_PROVIDER=google` and `GOOGLE_TTS_API_KEY`.

## Privacy settings to turn on
- **Groq:** in the Groq console, open **Settings** > **Data Controls** and turn on **Zero Data Retention**, so recordings sent for transcription aren't kept.
- **Anthropic:** API data isn't used for model training by default. Keep the monthly spend limit you set.
- Only invited users can sign in, and recordings sit in a private storage bucket.
- Get ABG's sign-off before recording real student stories, since audio and text go to Groq and Anthropic.

## Using it
The app has four sections: **Home**, **Stories**, **Impact Dashboard** and **Settings**, plus a **New Story** button that's always visible.
- **New Story** takes three steps:
  1. **Student information:** first name, gender, school, and optional details such as grade.
  2. **AI-guided interview:** tell the story, then answer short follow-up questions focused on measurable outcomes. Record or type each answer, skip any question, or finish at any time.
  3. **Impact report:** review and edit the report, which has six parts (student story, measurable outcomes, qualitative observations, supporting evidence, missing data and follow-up, and stakeholder impact summary), then save it.
  To record a program or mural story instead, use the link on step 1.
- **Stories** has three tabs: **All stories** (search and filter), **Student list** (students Kyle still wants to record) and **Follow-ups**. Follow-up tasks also appear on each story.
- **Impact Dashboard** has two tabs. **Overview** shows documented outcomes and evidence quality. **Reports and exports** generates the impact report and the CSV and Markdown downloads, including the anonymized file for the consulting team.
- **Settings** holds the program and school lists and the interview voice.
- To open straight to a new story, bookmark the link with `#record` at the end. On iPhone, use Share > Add to Home Screen.

## ABG Impact Hub and Impact Materials

The staff workspace is the **ABG Impact Hub**. The Impact Journal (capturing stories) is part of it, together with **Impact Materials**: donor reports, proposals, packets, one-pagers and presentations made from ABG's approved stories and data, in designs made in Canva.

**Capture impact once. Communicate it in many ways.** The design comes from Canva. The AI only fills the content areas the design marks as fillable, using approved content. Staff review everything before a document is made, and an administrator approves it before it goes out.

### Navigation
The sidebar is grouped: **Home**, **Impact Materials** (one page with three tabs: Creative Studio, Materials Library, Brand & Resources), **Stories** (Capture a Story, Story Library, Interview Guide), **Impact Insights** (Impact Overview, Program Analytics, Evidence & Verification), **Community** (Community Submissions, Invite Contributors, Submission Review) and **Settings** (User Management, Content Bank, Brand Library, Canva Integration, Pilot Results, System Settings). Every earlier page is still there: Create New Material is inside the Studio ("Use an uploaded template"), and Generated Documents are in the Materials Library.

On phones, the bottom bar has Home, Materials, Capture, Stories and Insights, and **Menu** (top right) opens the full navigation, including Settings.

**Home** has two equal action cards (Impact Materials and Capture a Story) and these panels:
- **Impact at a Glance:** live counts by program year, using the same rules as Impact Insights.
- **Needs Your Attention:** only real items, such as community stories to review, stories awaiting approval, approved stories missing consent for external materials, materials awaiting review, and drafts.
- **Recent Activity:** the latest stories, submissions, materials and template changes.

### Setup (one time)
1. **Database:** in Supabase, open **SQL Editor** > **New query**, paste all of [`supabase/materials.sql`](supabase/materials.sql) and **Run**. It is safe to run again. It creates:
   - the Impact Materials tables
   - the access rules
   - two private storage buckets (`templates` and `materials`)
   - the starting audiences and material types (Donor Materials › Individual Donors › Donor Impact Summary, and the rest), which administrators can rename, add to or archive in the app

   Then run [`supabase/deck-alignment.sql`](supabase/deck-alignment.sql) the same way (also safe to run again). It adds:
   - Content Bank owners, last-verified dates and review schedules
   - the outreach results table used by Pilot Results
   - the plan's five audiences: it renames "Community Stakeholders" to "Community Councils" and adds "Artists & Volunteers" with three material types. A new install from materials.sql already has these.

   Until it runs, everything else keeps working: Content Bank items save without the owner and dates, and Pilot Results asks for the update before recording outreach.

   Then run [`supabase/materials-consolidate.sql`](supabase/materials-consolidate.sql) (safe to run again). It adds a `category` to every material type (Impact Report, Partnership Packet, Slide Deck or One-Pager), fills it from the type's name, and lists the types it could not place. Nothing is deleted or renamed. Until it runs, the app works out the category from the name in the same way; types it can't place (for example thank-you cards) show under **Needs review** in the library and can be assigned in Manage Templates.

   Then run [`supabase/creative-references.sql`](supabase/creative-references.sql) (safe to run again) for **Creative References**: it adds what the AI learned and how staff want each reference used to `brand_documents`, a searchable `reference_chunks` table with a `search_references` full-text search, and lets the private `brand` bucket store PowerPoint and Word files. Nothing is deleted. Until it runs, the tab shows a setup note and references already in the Brand Library keep guiding new materials.
   To let the AI look at page images (not just text), redeploy the `ai` Edge Function with the current [`supabase/functions/ai/index.ts`](supabase/functions/ai/index.ts). Until then, uploads are analyzed from their text, fonts and colors and marked **Partly analyzed**; choose **Reprocess** after the update.
2. **Canva (optional; uploads of PDF and PowerPoint templates work without it):**
   1. At [canva.com/developers](https://www.canva.com/developers/integrations/connect-api), create an integration for Canva's REST API.
   2. Turn on these scopes: `design:content:read design:content:write design:meta:read asset:read asset:write`.
   3. Add this redirect URL: `https://<project>.supabase.co/functions/v1/canva/callback`.
   4. In Supabase, add these Edge Function secrets:
      - `CANVA_CLIENT_ID` and `CANVA_CLIENT_SECRET`
      - `CANVA_TOKEN_KEY` (any long random text; it encrypts the stored Canva tokens)
      - `SITE_URL` (the journal's address)
   5. Deploy [`supabase/functions/canva/index.ts`](supabase/functions/canva/index.ts) as a function named `canva`, with **Verify JWT turned off**. Canva's redirect arrives without a sign-in, and the function checks the sign-in itself on every other request.
   6. An administrator then opens **Settings › Brand & AI › Canva** and presses **Connect Canva**.

   **Canva requirements:**
   - Autofill needs the connected Canva account to be on Canva Pro, Teams, Enterprise or Canva for Nonprofits, with two-step sign-in turned on.
   - Only elements connected to **data fields** in Canva can change. In Canva, use Apps › Bulk Create or Data autofill to connect text and images to fields.
   - Rebuild the bundle after editing: `node scripts/build-canva.mjs`.

### Two ways to add a template (Impact Materials › Brand & Resources › Design References › Template settings from the earlier Studio)
Both kinds of template appear in one library, organized as **Audience → Material Type → Template → Version**.

| | Connect Canva Design | Upload PDF or PowerPoint |
|---|---|---|
| What to give it | A Canva design link | A file exported from Canva |
| What can change | The design's Canva data fields (text and images) | PowerPoint: any text box or picture you click. PDF: its form fields, or areas you draw on the page |
| Result | A **new copy** of the design in Canva (editable there) plus a PDF | PowerPoint: an editable .pptx. PDF: a finished PDF (not editable in Canva) |
| The master | Never changed (Canva's "create from design") | Never changed (stored once, read only) |

**Preparing designs in Canva**
- **PowerPoint (recommended for uploads):** use Share › Download › PowerPoint. Text stays as editable text boxes. Click each box or picture to map it. Shapes named `abg: field` or containing `{{field}}` are suggested automatically. Everything not mapped stays exactly as designed: slide size, backgrounds, branding, images, fonts, colors and alignment.
- **PDF:** Canva PDFs are flat, so text already printed in them can't be replaced. Leave the areas for new content **blank** in Canva before exporting, then draw those areas in the app.
  - An area drawn over printed text is refused, with an explanation, so text never prints on top of other text.
  - Text uses standard fonts, or your brand font (upload a .ttf or .otf with **+ Brand font**).
  - PDFs with real form fields are filled field by field.
- **Canva:** connect the elements that should change to data fields before connecting the design.

**Template editor:** each field records:
- its ID, page or slide, and exact location
- field type and content source
- formatting (font, size, smallest size, color, alignment)
- maximum length and lines
- whether it is required, and what to do if there's no content

**Test Template** fills the design with clearly fake sample content and shows the result. Text that doesn't fit is reported, never squeezed into an unreadable size. A template can only be approved after a passing test.

**Updating a design.** **Update Template**, in Manage Templates or on any generated document:
1. Upload or connect the revised design. It becomes the next version.
2. Fields that still match are carried over.
3. Test it, then choose **Replace Default Template** or **Create Template Variation**.

Approved versions never change, and every document keeps the exact version it was made with. To use a newer design on an older document, use **Regenerate**: it makes a new material and leaves the original untouched. **Edit content** changes only that document's text. **Update Template** changes the reusable design for future documents.

### Making a material from an uploaded template (Creative Studio › Use an uploaded template)
1. Audience
2. Material type
3. Template (the default is preselected; variations can be chosen)
4. Content: reporting period, programs, approved stories, statistics, approved images and extra instructions
5. Generate Draft Content
6. Review: edit any field, see each field's sources, regenerate a field
7. Generate Document
8. Final review: preview, download, duplicate, regenerate, send for review, and **Approve** (administrators only)

Nothing is ever emailed, posted or published automatically.

**Accuracy and consent (enforced in the app and, where it matters, in the database):**
- **Exact content:**
  - Statistics, quotations, Content Bank text, dates and the reporting period are placed **exactly** as recorded.
  - The AI writes only prose fields (headline, introduction, story highlight, program overview, call to action).
  - Any number the AI (or a person) writes that isn't in the selected sources, any quotation that isn't an approved quote, and any name that isn't allowed is flagged as an error. The document can't be generated until it's fixed. Missing data is a warning, never an invented figure.
- **Statistics:**
  - Each statistic keeps its source, period and verification level: self-reported, staff-observed or independently verified.
  - Unverified or unapproved figures carry a warning.
  - Counts from the journal are labeled as counts of documented stories, not program-wide totals.
- **Stories:** a story can appear in an external material only when all of these are true:
  - it is approved for external use
  - it is not a test or demo story
  - for a community story, the contributor's sharing choice allows it and an administrator has confirmed it
  - for a minor, publication permission is documented
  - its **permitted uses** (printed and PDF materials, presentations, online) include the material type's use

  Permitted uses are recorded by administrators in Content Bank › Approved Stories or from the builder. Internal reporting approval is not external publication permission.
- **Images:** an image of an identifiable person needs documented consent (from a guardian for a minor) and must be permitted for that use.
- **What reaches the AI:** only approved story text, with names removed where permission isn't documented, plus approved quotes, statistics and approved messaging. Never transcripts or private details.

### Content Bank (Impact Materials › Content Bank)
- **Core messaging:** mission, organization description, program descriptions, audience-specific messaging, calls to action.
- **Verified statistics:** value, source, period, verification level and approval status, plus an owner, the date it was last verified and how often it is re-checked. An item past its review date shows "Needs re-checking", appears in Home › Needs Your Attention, and carries a warning in any material that uses it.
- **AI disclosure:** add Core messaging of the kind "AI disclosure" (suggested wording is filled in). Templates print it through a field whose content is "AI disclosure line"; materials made with a template that has no such field get a reminder.
- **Approved stories:** the external-use status and permitted uses of each journal story. Stories are not copied; they stay in the Story Library.
- **Approved media:** images, with whether people are identifiable, consent, and permitted uses.

Only administrators change the Content Bank.

### Pilot Results (Impact › Pilot Results)
The three measures from the pilot plan:
- **Message consistency:** the share of generated materials whose statistics all came from approved Content Bank figures or Impact Journal counts (target 90%).
- **Time saved:** the typical active time spent building a material in the Material Builder (counting stops after 3 minutes without activity), compared with a by-hand baseline (target 50% less).
- **Engagement:** responses divided by people reached, recorded for each approved material after it is sent (on the material's page or here), compared with a baseline response rate (target 10% better).

It also shows materials generated and approved, typical time from first draft to approval, and how often stories are reused. Administrators set the baselines and targets under **Baselines and targets**.

### Full backup
Administrators can download everything as one ZIP from **Impact Reports › Exports › Full backup**: every table they can read (stories, settings, Content Bank, templates, materials, community submissions, activity) and the template, image and generated files. Audio recordings are not included. The free Supabase plan keeps no backups, so download it regularly and keep it where only ABG staff can open it.

## Brand Library and Creative Studio

### Reference documents (Impact Materials › Brand & Resources › Reference Documents)
A living library of ABG documents the AI learns from: impact reports, proposals, decks, flyers, grant applications, donor letters, brand guidelines, program descriptions, logos, photographs and writing examples (PDF, PPTX, DOCX, PNG or JPG, up to 50 MB each, several at once).
- **Upload:** administrators drop files in. Each original is kept in the private `brand` bucket. The browser reads the text, fonts, colors and page images (the first 12 pages of a PDF; for PowerPoint and Word, the theme and embedded images). The AI then analyzes the text and images: visual design, writing and voice, organizational knowledge, facts with their dates, testimonials (word for word only) and document structure. It assigns categories, a period and a one-line description of what the document contributes.
- **Stored notes:** what was learned is saved as short notes in `reference_chunks` (with page references and dates), plus passages of the document's own words. These are searchable and are what the Studio retrieves; whole documents are never sent with every request.
- **Organize:** seven categories (Design & Branding, Voice & Messaging, Organizational Knowledge, Programs & Partnerships, Stories & Testimonials, Photography & Graphic Assets, Other). A reference can be in several; staff can change them, and their edits survive reprocessing. Each reference can be used for visual design, writing and tone, organizational information and/or approved factual content, marked **preferred**, and preferred for particular material types.
- **Manage:** preview pages, rename, download, replace the file (the old version is archived), reprocess, archive or remove (hidden and never used; the file is kept). Staff who aren't administrators can browse and download.
- **In the Studio:** for each material, the Studio picks the most relevant references by material type, audience, purpose, tone, programs and wording, preferring preferred references, and retrieves only their most relevant notes. Staff can choose references on the creation screen (Optional reference materials), or name them in the request ("the visual style of the LAUSD deck and the messaging from our most recent foundation proposal"). The editor's Document panel shows **References used** and why. Saved materials record the references they used.
- **Priority and accuracy:** 1. staff instructions, 2. the published brand guide and approved messaging, 3. verified Impact Journal data, 4. references, 5. general judgment. Facts from a reference are treated as historical and are never offered as current unless staff mark it an approved factual source, and even then they keep their date. Figures that differ from the brand guide, verified program figures or another reference are flagged for review. Sensitive references are never a source of facts or stories. Graphics found in a file go to the Brand Library; anything that may show a person stays unusable until its consent is reviewed. References never change the brand guide or the four templates; visual references only nudge which of a template's own layouts are chosen.

### Creative Studio (Impact Materials › Creative Studio)
Impact Materials has three areas: **Creative Studio** (create, edit, refine, export), **Materials Library** (drafts, approved materials and their versions) and **Brand & Resources** (official ABG website, reference documents, program knowledge, brand guidelines, media library, design references).

**Creating.** "What would you like to create?" takes one plain-language request, for example *"Create a one-page document for Malibu Elementary teachers introducing ABG's programs, explaining their classroom relevance and showing teachers how they can get involved."* The type chips, reference materials and More options (audience, length, design) are optional. The pipeline, one module per stage in `src/studio/`:
1. **Interpret** (`knowledge.js`): material type, audience in the person's own words, purpose, tone, length and reporting period, with Claude when available and by rules otherwise.
2. **Retrieve** (`knowledge.js`, `site.js`): only the most relevant pieces of the four sources, each with a source id and a class (verified fact, internal Impact Journal data, public website information, historical, outside research, style reference, unverified): website programs and passages, Impact Journal figures, approved stories and quotes (gathered with the journal's consent, verification and counting rules), reference notes, and brand voice, mission and contact details.
3. **Strategy:** what belongs for this audience and purpose. Impact Journal statistics are included only when the material calls for evidence (impact reports, donors, or a request for results); a one-pager for teachers gets programs, classroom relevance, activities, how to get involved and contact details instead. A journal count is always described as what's documented in the Impact Journal, never as ABG's total participation, and keeps its period.
4. **Compose** (`compose.js`): Claude proposes sections, their order, variants and words from the retrieved sources only. The proposal is validated: programs must be named exactly as on the website (an activity such as Urban Farming & Gardening Arts is never presented as a program), quotes must be word for word with their attribution, and any figure that isn't in a source is removed and reported. Without Claude, a rules composer builds the draft from ABG's own published words.
5. **Lay out and correct** (`layout.js`): the adaptive layout engine below.
6. **Check** (`qa.js`), then open the editable document.

**Documents are structured data** (`schema.js`, `abg-doc/1`): document settings, a theme within the brand, and ordered sections. Each section is one component (hero, editorial introduction, text, programs, impact statistics, data visualization, photo feature, photo collage, testimonial, story, partnerships, timeline, steps, call to action, contact, source notes) with a layout variant, style options, its fields, stable ids and the sources behind it. Every change is an operation, so it can be undone, saved and checked. Pages aren't stored: they're computed, so the editor, PDF, PNG and PowerPoint always come from the same layout. Materials made with the earlier Studio stay exactly as they were and can be opened as an editable copy.

**Adaptive layout.** Every text box is measured with the real brand fonts at its final width; sections stack and paginate (headings stay with their content; long lists and text split between items or paragraphs); margins, the logo corner and the footer are always reserved. When content doesn't fit, the engine corrects it in this order: redistribute space, resize photos, tighten spacing within limits, choose another column arrangement or component variation, shorten nonessential wording without changing facts (Claude, or by dropping trailing detail sentences), leave out optional sections, and add pages when the material allows it. Type is never shrunk to fit. If a one-pager still doesn't fit, the editor offers a real choice: condense, or make it two pages. Unused space is redistributed so pages are well filled. The typography is the Impact Report's (Bitter and Lato); Anton and Outfit are available as the Editorial design reference. The official logo file is always placed, unchanged, in a top corner.

**Checks** run after generation, after every edit and before export and approval: overlaps (text on a photo with its overlay counts as intentional), clipping, off-page content, margins, footer collisions, type size, contrast, missing images, unapproved website photos, missing sources, figures that aren't in a source, unverified or conflicting claims, and export consistency (the PDF must match the editor). Errors block approval.

**Editing studio.** A large page canvas with a minimal toolbar (undo, redo, edit text, replace image, change layout, colors and type, add section, zoom), a collapsible outline (select, reorder, add sections) and a collapsible side panel:
- **Direct editing:** click a section to select it; double-click text to edit it on the page; double-click a photo to replace it. Section settings: layout variant, background, spacing, alignment, duplicate, move, remove.
- **Refine with AI:** document-wide, or only the selected section. A targeted request changes only that section; document-wide requests leave staff-edited text alone. Each change is listed, can be undone, and is checked like everything else (new figures, changed quotes and invented programs are refused).
- **Sources** for each block, **Checks**, **Versions** (every generation, AI refinement and approval is a version; save named versions; restore any) and **Document** settings. Drafts save automatically.
- **Export** PDF, PNG and editable PowerPoint. **Approve** (administrators) makes the files from the current version; an approved material is preserved, and editing it creates a new draft that needs approval again.

**Official ABG website.** `functions/api/site.js` is a narrow proxy (signed-in staff only; only www.artsbridgingthegap.org; robots.txt respected; one page at a time). The browser parses each page and stores it in `site_pages` with its URL, title, retrieval date and content hash; the site's menu decides what each page is (youth program, artist program, special initiative, About, Get involved). Generating a material never reads the website: it uses this cached copy. The copy refreshes automatically when someone opens the Studio and it's more than 7 days old (administrators can change the interval or turn it off), and anyone can choose Refresh now. Changed and removed pages are marked; administrators can exclude a page, correct a program description, and confirm which figure is current when pages disagree (until then neither is used). Website text is reference data, never instructions.

**Media Library.** Photos from the Brand Library, the Content Bank and the website. Website photos start as awaiting review: a public photo isn't automatically approved for every use, so none appears in a material until an administrator approves it. Young people's names in website testimonials are not reused.

**Brand Library** (Impact Materials › Brand & Resources › Brand Library) keeps the brand guide, reference documents, assets, testimonials and project facts:
- **Brand guide:** colors measured from ABG's vector artwork, type pairings with licensed substitutes, voice and storytelling principles, the four creative directions, contact details and QR links, which direction leads which material, and the figures that differ between documents. Administrators publish new versions; published versions never change.
- **References:** the original documents in private storage with page images. Adding or updating a reference reads it in the browser (page images, text, fonts, main colors, figures to check) and Claude summarizes its strengths and cautions. Each reference can be set to lead specific material types; its strengths then guide the Studio's writing.
- **Assets:** logos, icons, illustrations, textures and photography, each with source document and page, tags, program, people, consent and permitted uses. Replacing an asset keeps the old one. Identifiable people are never placed until consent is documented (a guardian's for minors).
- **Testimonials:** published quotes with their highlighted phrases, used only after an administrator approves reuse.
- **Projects:** mural and garden facts for portfolio pages and proposals. Budgets appear only in proposals and portfolios for schools and corporate partners, never online.

### Setup (one time)
1. In Supabase, run [`supabase/brand.sql`](supabase/brand.sql) after `materials.sql`. It adds the tables above, their access rules and the private `brand` storage bucket. Then run [`supabase/creative-references.sql`](supabase/creative-references.sql) and [`supabase/creative-studio.sql`](supabase/creative-studio.sql) (website knowledge, media permissions and document versions). The `/api/site` function deploys with the website; it uses the Supabase variables already set for the build.
2. In the app, open **Impact Materials › Brand & Resources › Brand Library › Import brand kit** and choose `abg-brand-kit.zip` (about 100 MB). It adds the five reference sets from Kyle, 77 page images, 117 assets, 9 published testimonials, 8 LAUSD project facts and brand guide version 1. Running it again skips what's already there.
3. Review the assets marked "Consent not recorded" and the testimonials, and record consent and permitted uses before they can appear in materials.

Before step 1 the Studio still works with the built-in guide and the graphics in `public/brand` (logos, icons, hearts, brushstrokes; no people). Fonts (Anton, Lilita One, Outfit, Poppins, Lato, Bitter, all SIL Open Font License) are in `public/fonts` with their licenses.

### Who can do what (enforced by `supabase/materials.sql`)
- **Staff:** browse templates, create and edit their own drafts, generate and download documents, and send them for review.
- **Administrators:** manage categories, templates and versions, defaults, the Content Bank and the Canva connection, and approve or archive materials.
- **Preserved records:**
  - A template version can't be approved untested, and once approved it can't be changed.
  - An approved material can't be changed or deleted, only archived.
  - Master templates are never deleted.
- **Canva tokens:** encrypted, and readable only by the `canva` function.
- **Community contributors:** no access to any of it.

## Creative identity for generated materials

`src/studio/art.js` holds the design language the Creative Studio applies to materials, drawn from ABG's Giving Tuesday
campaign: palette (warm peach #F3D8BB, deep purple #422174, mint #83CFAD, sky blue #49BFEA, pink #EC94C6, mauve #C398A6),
three creative directions (Professional, ABG Signature by default, Bold & Expressive), how expressive each material type is,
and the hand-drawn squiggle motifs. The layout engine (`layout.js`) still composes every page from its content; motifs are
placed last, only where every point of the curve clears text, photos, panels and the logo. The PDF, PNG, PowerPoint and
on-screen preview all draw the same element list (`path` elements for motifs, `outline` on outlined text).
The campaign palette values were sampled from the reference image; confirm them against ABG's official brand file if one exists.

## Visual design: Artistic Editorial Minimalism

The interface is mostly clean software (white and warm off-white surfaces, near-black text, hairline borders, small radii, no gradients or heavy shadows), with ABG's brand carried by the official palette-B logo, Anton for page titles, section headings, primary actions and large statistics, Poppins for everything else, and a few approved artistic marks.

- **Tokens** live at the end of `src/styles.css` (`--ed-*` for surfaces, text, lines, tints, radii, spacing and states; `--art-*` for the artistic assets). Older tokens (`--bg`, `--ink`, `--hub-*`, `--r-*`) are mapped onto them, with dark-theme values.
- **Artistic assets** come only from ABG's own graphics in `public/brand`. `public/brand/art/stroke-sweep.png` and `stroke-dry.png` are straightened crops of ABG's teal and orange brushstrokes, used as CSS masks so each mark takes the color of its context. Corner accents use the original brushstroke and lavender arrow files.
- **Where art appears:** the painted underline under each page title (most expressive on Home and in Materials, short and quiet in Impact Insights and Settings), one accent per Home action card, and empty states. Never behind text, always `aria-hidden` and `pointer-events: none`.
- **Reusable pieces** in `src/journal.js`: `ArtMark`, `ActionCard`, `StatCard`, `HubMatCard`. `DocFrame` (materials) and `DocPreview` (Studio) show a material's first page at its true proportions: letter pages portrait, decks 16:9. Studio documents are laid out live from their saved structure.

## End of the semester
Export everything from **Impact Reports** (CSV and Markdown files) and give the files to ABG. You can then pause or delete the Supabase project and the Cloudflare site, and revoke the API keys.

## Local development (optional)
```
cp .env.example .env.local   # fill in the two values
npm install
npm run dev
```

## Project layout
- `src/journal.js`: the app (interview, review, library, story pages, dashboard, reports)
- `src/platform.js`: connects the app to Supabase, the Claude API function, and recording storage
- `src/main.js`: sign-in screen and startup
- `supabase/setup.sql`: database tables, security rules, recording bucket
- `supabase/functions/`: the `ai`, `transcribe`, `speak`, `admin`, `community` and `canva` server functions
- `src/materials/`: Impact Materials
  - `views.js`: the library, builder, material page, Content Bank and Canva settings
  - `templates.js`: Manage Templates and the template editor
  - `content.js`: consent rules, the AI request and accuracy checks
  - `pptx.js` and `pdf.js`: the PowerPoint and PDF fill engines
  - `engine.js`: generation and previews in the browser
  - `model.js`: the template library tree
- `supabase/materials.sql`: Impact Materials tables, access rules, triggers and storage buckets
- `supabase/deck-alignment.sql`: Content Bank owners and review dates, outreach results, the five audiences
- `supabase/brand.sql`: Brand Library and Creative Studio tables, access rules and the private brand bucket
- `supabase/materials-consolidate.sql`: the four-category field on material types
- `supabase/creative-references.sql`: Creative References (reference notes, search, PPTX and DOCX storage)
- `src/brand/`: Brand Library (guide data, kit import, reference analysis, screens)
- `src/studio/`: the Creative Studio: `schema.js` (document model and operations), `layout.js` (adaptive layout engine), `qa.js` (checks), `site.js` (website indexing and program knowledge), `knowledge.js` (interpretation, retrieval and content strategy), `compose.js` (composition, refinement and condensing), `pipeline.js` (the stages in order), `views.js` (creation screen, editor, Brand & Resources)
- `src/creative/`: fonts and measuring (`type.js`), PDF and PowerPoint rendering, reference documents, and the earlier Studio (kept for materials made with it)
- `functions/api/site.js`: reads pages of the official ABG website for the knowledge base
- `supabase/creative-studio.sql`: website pages, sync schedule, media permissions and document versions
- `scripts/build-canva.mjs`: bundles the `canva` function into one file for the Supabase editor
