# ABG Impact Hub: Ownership, Access and Maintenance

What ABG needs to own so it can run the Hub without the consulting team. Credentials are never written in this document.

## Accounts ABG needs

| Service | Used for | Currently held by | Action |
|---|---|---|---|
| GitHub (`jacobpajimola-jpg/abg-impact-journal`) | Source code, deploy trigger | Consultant (Jacob) | **Transfer the repository** to an ABG GitHub account or organization (Settings › Transfer ownership), or add an ABG owner. |
| Cloudflare (Pages project `abg-impact`, serving abg-impact.pages.dev; the older `abg-impact-journal` project only forwards old links) | Hosting | Consultant | Add an ABG account as a member with Administrator access, or move the project to an ABG Cloudflare account and reconnect GitHub. |
| Supabase (project `xegdhqyymexidxmsukhj`, org "Seas the Day Consulting") | Database, sign-in, storage, functions | Consultant's organization | **Transfer the project** to an ABG-owned Supabase organization (Project Settings › General › Transfer project), and put billing on ABG's card. |
| Anthropic Console | Claude API key | Confirm | Create the API key under an ABG-owned account; set a spend limit; replace the `ANTHROPIC_API_KEY` secret. |
| Groq Console | Transcription and voice key | Confirm | Same as Anthropic: ABG-owned account, then replace `GROQ_API_KEY`. |
| Canva Developer (optional) | Canva template connection | Confirm | Only if ABG uses it: ABG-owned integration, then update the three `CANVA_*` secrets. |
| DNS for artsbridgingthegap.org | Custom domain | ABG (website host) | Add one CNAME when ABG approves the custom domain (see `TECHNICAL.md`). |

After each transfer, remove consultant access that's no longer needed, and rotate any key the consultant created.

## Hub administrators

Keep at least two ABG administrators in Settings › Team & Access. Administrators manage people and settings inside the
Hub; they don't need any of the service accounts above.

## Maintenance responsibilities

| Task | How often | Who | How |
|---|---|---|---|
| Full backup | Monthly | Hub administrator | Reports & exports › Full backup (ZIP) → ABG shared drive |
| Review people and roles | Each semester | Hub administrator | Settings › Team & Access |
| Check bills and usage | Monthly | Operations / finance | Supabase, Anthropic, Groq dashboards |
| Website knowledge refresh | After big website changes | Any staff | Materials › Brand & Resources › Official ABG Website › Refresh |
| Approve new website photos | As they appear | Administrator | Materials › Brand & Resources › Media Library |
| Dependency updates and security patches | Each semester | Developer | `npm audit`, update, test exports, deploy |
| Rotate API keys | Yearly, or when someone with access leaves | Account owner | Create a new key, update the secret, delete the old key |

## Recommended backup schedule

- Supabase Pro daily backups (automatic, 7 days).
- Monthly full backup ZIP kept for at least a year in ABG's shared drive.
- A full backup before any database change or large import.

## Support and troubleshooting

1. Check `docs/ADMIN-GUIDE.md` › Troubleshooting and Help & Resources inside the Hub.
2. Check service status pages: Supabase, Cloudflare, Anthropic, Groq.
3. Supabase › Edge Functions › Logs shows server errors. The functions log error codes and sizes, not story text.
4. For code changes, any JavaScript developer can work from `docs/TECHNICAL.md`; no proprietary tools are involved.
