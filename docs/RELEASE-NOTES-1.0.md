# ABG Impact Hub 1.0: Release Notes

December 2026. The first production release of Arts Bridging the Gap's Impact Hub.

## What the Hub does

- **Capture stories** through guided interviews, recorded or typed, on a laptop or phone, with transcription and an AI-drafted summary and outcomes that staff review and approve.
- **See the impact** in Impact Insights: young people engaged, outcomes, opportunities for artists, each figure opening to the stories behind it.
- **Create materials** in the Creative Studio: describe what you need and get an on-brand Impact Report, Partnership Packet, Slide Deck or One-Pager built from approved information, editable section by section and exported as PDF, PowerPoint or PNG.
- **Collect community stories** through the public Share Your Story page, reviewed before they count.

## New in 1.0

- Back and Forward work in the browser, every page has its own address and title, and links can be shared with colleagues.
- **Help & Resources** with searchable answers, metric definitions, and the privacy and AI-use disclosure; a short welcome tour on first visit.
- **Recently deleted:** a deleted story can be restored by an administrator for 30 days.
- **Settings** in five areas: My Profile, Organization, Team & Access, Brand & AI, Data & Privacy. Includes "Log out on all devices".
- **Home** greets you by name and shows recent stories and what needs your attention.
- **Search** now finds reference documents and help topics as well as stories, materials and pages.
- Content Bank and Brand Library live in **Materials**; Pilot Results in **Impact**.
- The app loads faster: the main download is less than half its previous size.
- A branded "page not found" page, a calm recovery screen if a page fails, and a footer with the version.

## Before go-live (administrators)

1. Run `supabase/v1-hardening.sql` in the Supabase SQL Editor.
2. Paste the email templates from `docs/email-templates/` into Supabase.
3. Set a monthly spend limit on the Anthropic API key.
4. Remove demo stories and test accounts that aren't needed.
5. Make the first full backup.

## Known limitations

- Restoring a deleted story doesn't restore links that other stories had to it.
- Duplicate records of the same young person can't be merged from the interface yet; link stories to the right record instead.
- The Hub doesn't send email notifications; items needing attention appear under the bell.
- AI features need the Anthropic and Groq services to be available; when they aren't, the Hub explains and nothing is lost.
- Deactivated users' open sessions end when their sign-in token expires (about an hour).
- The custom domain, branded emails, account transfers and the database hardening script need ABG's approval and access, so they're prepared but not applied.
- Automated tests run outside the repository.

## Documentation

`docs/QUICK-START.md` (staff), `docs/ADMIN-GUIDE.md` (administrators), `docs/TECHNICAL.md` (developers),
`docs/OPERATING-COSTS.md`, `docs/OWNERSHIP-AND-MAINTENANCE.md`, `docs/SECURITY-REVIEW.md`, `docs/TEST-RESULTS.md`,
`docs/DEMO-SCRIPT.md`, `docs/ROADMAP.md`, `docs/PRODUCTION-READINESS.md`, `CHANGELOG.md`.
