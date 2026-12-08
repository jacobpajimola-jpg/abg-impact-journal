# Changelog

All notable changes to the ABG Impact Hub. Versions follow `src/version.js`.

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
