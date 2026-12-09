# Changelog

All notable changes to the ABG Impact Hub. Versions follow `src/version.js`.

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
