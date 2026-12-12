# ABG Impact Hub: Operating Costs

Prices were checked December 8, 2026, from each provider's pricing page or documentation (sources at the end).
**Usage figures are estimates** based on how ABG is expected to use the Hub. Watch the first two months of bills and adjust.
ABG's current plan on each service is not visible from the code; confirm it in each account.

## Summary

| Service | What it does | Plan | Monthly cost |
|---|---|---|---|
| Cloudflare Pages | Hosts the app; sign-in and website-reader functions | Free | **$0** |
| Supabase | Database, sign-in, file storage, server functions | Pro recommended (Free possible) | **$25** on Pro ($0 on Free) |
| Anthropic Claude API | Interview questions, story drafts, evidence, search, materials, Builder chat and web research | Pay as you go, capped by the Hub's monthly AI budget | **≈ $5–20**, by usage (estimate) |
| Groq | Transcription; optional natural voice | Pay as you go | **≈ $1–3** (estimate) |
| Domain | `impact.artsbridgingthegap.org` | Subdomain of ABG's existing domain | **$0** extra |
| Canva | Optional template connection | ABG's existing Canva plan | **$0** extra |
| **Total** | | | **≈ $29–43 / month on Supabase Pro**, ≈ $4–18 on Supabase Free |

## Details

**Cloudflare Pages: $0.** The free plan includes unlimited static requests and bandwidth, 500 builds a month and 100,000
function requests a day. The Hub uses a few builds a month and a handful of function requests per user per day.

**Supabase: $25/month on Pro (recommended).** Pro includes 8 GB of database disk, 100 GB of file storage, 250 GB of
bandwidth, 100,000 monthly active users and daily backups kept 7 days; usage above that is billed per GB. The Free plan
($0) has 500 MB of database, 1 GB of file storage, no automatic backups, and **pauses projects after a week of
inactivity**, which is risky for an organization tool. Recordings are the main storage use: about 1 MB per minute of
audio, so 20 twenty-minute interviews a month add roughly 0.4 GB a month; Pro covers years of that.

**Anthropic Claude API: usage-based.** Claude Sonnet 5.5 costs $2 per million input tokens and $10 per million output
tokens; Haiku 5.5 (quick tasks) costs $0.10 and $0.50 for prompts up to 100,000 tokens.
Rough cost per action (estimates): drafting a story from an interview ≈ $0.05–0.15; generating a material ≈ $0.10–0.30;
a search or small rewrite ≈ under $0.01. Example month: 20 stories + 20 materials + everyday searches ≈ $5–10.

**Material Builder chat and research (v1.7), estimates.** A chat message that edits a material sends the material,
the relevant ABG knowledge and the recent conversation: about **$0.05–0.10** each. Web research is off by default; a
research request (up to 5 searches and 5 page reads by default) costs about **$0.10–0.30**: searches are $10 per
1,000 ($0.01 each) plus the tokens of the pages read. Example month: 20 materials + 100 chat messages + 10 research
requests ≈ $5 + $8 + $2 ≈ **$15**.

**The monthly AI budget.** Settings › Brand & AI › AI usage & budget shows what the Hub has spent this month and stops
new AI requests at the budget (default **$30**), so a busy month can't surprise ABG. The figures are the Hub's own
estimate from token counts at list prices; the Anthropic Console bill is the final word.

**Groq: usage-based.** Whisper Large v3 transcription costs $0.111 per hour of audio (minimum 10 seconds per request).
20 interviews × 20 minutes ≈ 6.7 hours ≈ $0.75. The optional natural voice (Orpheus) costs $22 per million characters;
spoken questions are cached, so typical use is well under $2 a month.

**Domain: $0 extra.** A subdomain uses ABG's existing artsbridgingthegap.org registration; there's no added fee on
Cloudflare Pages. (Supabase's own custom-domain add-on, $10/month, is not needed.)

## Costs that grow with use

| Grows with | Service | Rate |
|---|---|---|
| Stories drafted, materials generated, chat edits, searches | Anthropic | per token (above) |
| Web research | Anthropic web search | $10 per 1,000 searches, plus tokens |
| Minutes of audio recorded | Groq | $0.111 per hour |
| Recordings and files stored past 100 GB | Supabase Pro | $0.0213 per GB-month |
| Database past 8 GB | Supabase Pro | $0.125 per GB-month |
| Bandwidth past 250 GB | Supabase Pro | $0.09 per GB |

## Controls

- The Hub's **AI usage & budget** setting stops AI requests at a monthly amount (default $30).
- Also set a **monthly spend limit** in the Anthropic Console (a second safety net) and a usage alert in Groq.
- Supabase › Organization › Usage shows storage and bandwidth; Pro can enable a spend cap.
- The Hub caches spoken questions and only calls AI when someone asks it to.

## Sources

- Supabase pricing: https://supabase.com/pricing
- Cloudflare Pages limits and Functions pricing: https://developers.cloudflare.com/pages/platform/limits/ and https://developers.cloudflare.com/pages/functions/pricing/
- Anthropic API pricing (tokens and web search): https://platform.claude.com/docs/en/about-claude/pricing
- Groq pricing: https://groq.com/pricing and https://console.groq.com/docs/model/whisper-large-v3
