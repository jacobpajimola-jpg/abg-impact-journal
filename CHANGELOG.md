# Changelog

All notable changes to the ABG Impact Hub. Versions follow `src/version.js`.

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
