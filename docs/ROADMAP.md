# ABG Impact Hub: Future Development Roadmap

Kept separate from the v1.0 release. **Essential maintenance** keeps the Hub safe and working; **optional development**
adds value when ABG has time and budget. Nothing here is required to operate v1.0.

## Essential maintenance

| Item | Why | Effort |
|---|---|---|
| Run `supabase/v1-hardening.sql` | Server-side rule: only administrators delete stories | 5 minutes |
| Transfer accounts to ABG (see `OWNERSHIP-AND-MAINTENANCE.md`) | ABG must own its data, code and billing | 1–2 hours |
| Anthropic spend limit and Groq usage alert | Cost control | 10 minutes |
| Branded Supabase email templates (`docs/email-templates/`) | Invitations and sign-in emails look like ABG | 15 minutes |
| Monthly full backups | Recovery | 5 minutes a month |
| Semester dependency updates and `npm audit` | Security patches | 1–2 hours a semester |
| Supabase Pro plan | Daily backups, no pausing | Billing change |

## Recommended next (small, high value)

| Item | Benefit | Effort |
|---|---|---|
| Per-person hourly limit in the `ai` Edge Function | Caps AI cost if an account is misused | Half a day |
| Restrict Edge Function CORS to ABG's domains; add a Content-Security-Policy | Defense in depth | Half a day, with a live test |
| Custom domain `impact.artsbridgingthegap.org` | Trust and a memorable address | 1 hour with DNS access |
| Move the automated test suites into the repository with a GitHub Action | Future developers can verify changes | 1 day |
| Custom SMTP for Supabase Auth (e.g., ABG's email provider) | Higher email limits, ABG sender address | 1 hour |

## Optional development

| Item | Benefit | Effort |
|---|---|---|
| Restore links between stories when a deleted story is restored | Completes Recently deleted | Half a day |
| Merge duplicate student records from the interface | Cleaner counts when the same person was entered twice | 1–2 days |
| Email notifications (weekly digest of items needing attention) | Fewer missed approvals | 1–2 days |
| Scheduled automatic full backups to ABG's cloud drive | Removes a manual step | 1 day |
| Spanish interface and interview guide | Wider community participation | 3–5 days |
| Split `src/journal.js` into feature modules | Easier maintenance for future developers | 2–3 days, no visible change |
| Multi-year trend charts in Impact Insights | Year-over-year storytelling for donors | 2 days |
