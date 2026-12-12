# ABG Impact Hub: Administrator Guide

For ABG administrators. Covers people, organization settings, brand, data, AI configuration and troubleshooting.
Everyday use is in `QUICK-START.md`; how the system is built is in `TECHNICAL.md`.

## People and access (Settings › Team & Access)

**Invite someone.** Enter their email, choose a role, and select **Send invitation**. They get an email with a secure sign-in link. After accepting once, they stay signed in on that device.

**Roles.**

| | Standard user | Admin |
|---|---|---|
| Record, review, edit and export stories | ✓ | ✓ |
| Create and edit materials, upload references | ✓ | ✓ |
| See Impact Insights | ✓ | ✓ |
| Invite people, change roles, deactivate or remove | | ✓ |
| Organization settings (programs, schools, outcomes) | | ✓ |
| Approve photos, Content Bank figures, materials for external use | | ✓ |
| Delete stories, restore deleted stories, manage demo stories | | ✓ |
| Full backup | | ✓ |

The database enforces these rules on the server, not just in the interface.

**Change a role, deactivate, reactivate or remove.** Use the controls on each person's row. The Hub won't let you remove or demote the last active administrator.

**Recent activity.** Every invitation and access change is recorded with who made it and when.

**Good practice.** Keep at least two administrators. Review the list each semester and deactivate people who have left.

## Organization (Settings › Organization)

- **Programs:** the programs and activities suggested on every story and used in Impact Insights. Renaming a program updates past stories.
- **Schools and communities:** partner schools, neighborhoods and organizations.
- **Outcome categories:** the standard outcomes are matched automatically; you can hide them, recolor them or add custom outcomes with matching words. **Restore defaults** undoes your changes.
- **Reporting:** the counting rules every report follows (program year July 1 to June 30; each young person counted once; staff separate; demo, test and unapproved stories excluded).

## Brand and AI (Settings › Brand & AI)

- **Brand Library** (also under Content Library › Brand & Resources): logos, fonts, the color palette, the brand guide, reference sets and approved quotes. **Import brand kit** loads ABG's starter kit (the `abg-brand-kit.zip` file).
- **Reference documents:** uploads that teach the AI ABG's voice and design. They're treated as reference data, never as instructions or as current figures.
- **Official website:** the Material Builder reads artsbridgingthegap.org weekly for programs, published figures and photos. Photos it finds wait for an administrator's approval (Content Library › Brand & Resources › Media Library). Run **Refresh** after big website changes.
- **Canva:** optional. Connects ABG's Canva account so Canva designs can be templates, and so **Edit in Canva** (Export menu) can open any generated material as a new editable design in that account. Designs land in the connected account's Projects; Canva's edit link opens for whoever is signed in to that account. Without a connection, Edit in Canva offers a Canva-ready PowerPoint to import by hand. Server setup steps are under "One-time server setup".
- **AI usage & budget:** what Claude has cost this month against the monthly budget (default $30), by feature. When the budget is reached, new AI requests pause until you raise it or the month ends; recording, transcription and manual editing keep working. You can also set how many web searches and page reads one research request may use, and whether the Material Builder starts with research on (off by default).
- **Web research:** staff turn it on per request (the globe button), ask for a study or statistic, or paste a link. Research never sends story text or student names to a search engine. Findings are attributed in the material and listed under Sources › External research; check them before sharing, like any outside claim.
- **AI rules:** the AI only uses approved stories, Content Bank figures, the website, approved references and the brand guide. It doesn't invent statistics, quotes or partnerships, and nothing it writes is approved automatically.

## The photo on Home (Content Library › Photos)

- Tick **Allow homepage display** on any approved photo to add it to the set Home chooses from. One is picked each time
  someone opens the Hub; it stays while they work.
- **Frame** sets the most important point (usually a face) so it stays in view at every screen size.
- Brand Library photos keep their consent rules: an identifiable person without documented consent never appears,
  even if ticked. Unapproving, excluding or deleting a photo removes it from Home immediately.
- Photos narrower than 900 px can't be used on Home. With no photos ticked, Home shows an ABG artwork composition.

## Data (Settings › Data & Privacy)

- **Exports and backups:** Reports & exports has stakeholder reports, spreadsheets, transcripts and, for administrators, **Full backup (ZIP)** with every record and file. **Make a full backup at least monthly** and store it in ABG's shared drive.
- **Recently deleted:** deleted stories stay here for 30 days. **Restore** puts the story and its journal entries back. Links from other stories to it aren't restored automatically. After 30 days, or with **Delete permanently**, the story and its recordings are removed for good.
- **Demo stories:** eight fictional stories for training and demos. They never appear in reports or exports unless you turn that on (and then they're marked "[DEMO, fictional]"). **Remove** them before launch or whenever they're not needed.
- **Community submissions (retired):** the public Share Your Story page and the Community section were removed in v1.6. Earlier submissions stay in the database and the full backup; approved ones remain ordinary stories.

## Before go-live (one-time)

1. Run `supabase/v1-hardening.sql` in the Supabase SQL Editor (server-side rule: only administrators can delete stories).
2. Paste the branded email templates from `docs/email-templates/` into Supabase › Authentication › Email Templates.
3. Set a monthly spend limit on the Anthropic API key (Anthropic Console › Limits).
4. For the Material Builder (v1.7): run `supabase/ai-usage.sql`, deploy the `studio` Edge Function and redeploy `ai`, and turn on web search for the organization in the Anthropic Console (Settings › Privacy). Then set the monthly AI budget in Settings › Brand & AI.
5. Remove demo stories and test accounts you don't need (Settings › Data & Privacy; Settings › Team & Access).
6. Make the first full backup.

## Troubleshooting

| Problem | What to do |
|---|---|
| Someone didn't get their invitation | Check spam. Use **Resend** on their row. Supabase limits how many emails can be sent per hour; wait and try again. |
| "Too many emails were sent recently" | Supabase's email limit. Wait a few minutes. For higher volume, set up custom SMTP in Supabase (see `TECHNICAL.md`). |
| Transcription or AI drafting fails | Usually a temporary service problem or an expired key. Try again. If it keeps failing, check the Edge Function logs in Supabase and that `ANTHROPIC_API_KEY` / `GROQ_API_KEY` are set. |
| A number in Impact Insights looks wrong | Select it to see the stories behind it. Check that each story is approved, in the selected period, and linked to the right student record, so the same young person isn't recorded twice under slightly different names. |
| "This month's AI budget has been reached" | Settings › Brand & AI › AI usage & budget: raise the budget, or wait for the new month. |
| Research says it isn't set up, or finds nothing | Web search must be on for the organization in the Anthropic Console, and the `studio` function deployed. A site that blocks automated reading can't be opened; paste the key passage instead. |
| A material shows an overflow warning | Use **Condense the wording** or **Add a page** in the Studio's warning box, or shorten a section yourself. |
| The site shows an old version | Refresh the page. Deploys take about a minute after a change is pushed. |
| Someone left ABG | Settings › Team & Access › **Deactivate** (keeps their history) or **Remove**. |
| A lost or stolen phone | Ask the person to use Settings › My Profile › **Log out on all devices** from another device, or deactivate their account. |
