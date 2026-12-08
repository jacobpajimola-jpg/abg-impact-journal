# Changelog

All notable changes to the ABG Impact Hub. Versions follow `src/version.js`.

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
