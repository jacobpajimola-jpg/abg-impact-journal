# Security Review: ABG Impact Hub v1.0

Reviewed December 8, 2026, from the code in this repository (app, Pages Functions, Edge Functions, SQL policies).
Nothing here was tested by attacking the live site; findings come from reading the code and running the automated suites.

## Summary

The Impact Hub's security model is sound for an internal nonprofit tool: invitation-only, passwordless sign-in;
every server call checks who is calling; the database enforces its own rules (row-level security) instead of trusting
the app; secrets live only on the servers. One server-side gap was found and fixed in a SQL script that is ready to run.
Three improvements are recommended but need a deploy or a decision.

| # | Finding | Severity | Status |
|---|---|---|---|
| 1 | Any active user could delete a story through the database API; only the app's interface limited Delete to administrators. | Medium | **Fixed in `supabase/v1-hardening.sql`**, which must be run once in the Supabase SQL Editor (needs ABG's OK). |
| 2 | The `ai` Edge Function has request-size limits but no per-person hourly limit. A signed-in account (or a stolen session) could run up API costs. | Medium | **Recommended.** Set a monthly spending limit in the Anthropic Console now (no code needed); add an hourly cap per user in a later release. |
| 3 | Edge Functions answer CORS requests from any origin (`*`). They all require a valid sign-in token, so this doesn't expose data, but limiting it to ABG's own sites is better practice. | Low | **Recommended** with the custom-domain change. |
| 4 | No Content-Security-Policy header. | Low | **Recommended.** Needs a live test because the app loads fonts, Supabase, pdf.js workers and blob URLs. HSTS was added in v1.0. |
| 5 | Deactivated people can't sign in again, but an already-open session keeps working until its token expires (about an hour). | Low | Accepted. "Log out on all devices" (new in v1.0) ends sessions immediately for your own account. |

## What was checked

**Authentication.** Supabase Auth with email codes or links; `shouldCreateUser: false`, so only invited addresses can sign in.
No passwords exist to leak or reset. Sessions are refreshed automatically; a first-party HttpOnly cookie (`/api/session`)
keeps people signed in on devices that clear storage. Logging out clears both. v1.0 adds "Log out on all devices".

**Authorization (server side).**
- Database: every table in `supabase/*.sql` enables row-level security. Reads and writes require an *active* user
  (`is_active_user()`); settings (`config/...`), user roles, website-sync controls, photo approvals and Content Bank
  approvals require an administrator (`is_admin()`), enforced by policies and triggers.
- Edge Functions: `admin` (invitations, roles, deactivation) checks the caller is an administrator and writes every
  change to `audit_log`; `ai`, `transcribe` and `speak` verify the caller's token; `canva` checks the material's owner
  or an administrator; `community` (public Share Your Story) rate-limits by connection and caps sizes.
- Pages Function `/api/site` (website reader) verifies the caller with Supabase, only fetches www.artsbridgingthegap.org,
  respects robots.txt and caps response size.

**Secrets.** API keys (Anthropic, Groq, Canva, Supabase service key) exist only as Edge Function secrets. The browser
gets the Supabase *anon/publishable* key, which is designed to be public and is limited by row-level security.
No keys, passwords or tokens are in the repository (`.env.example` holds placeholders only). No `console.log` calls.

**Input handling.** React escapes all text it renders. Uploaded documents and website text are passed to the AI as
labeled reference data with instructions to never follow text inside them. File uploads go to private storage buckets
with type checks; photos of people go only to the private `brand` bucket.

**Participant privacy.** First names or pseudonyms only; external materials use a first name only with documented
permission. Demo and test stories are excluded from every total and export. AI drafts are never auto-approved.
Deleted stories are kept 30 days (administrators only) and then purged with their recordings.

**Headers.** `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: same-origin`,
`Permissions-Policy` (microphone only for this site), and in v1.0 `Strict-Transport-Security`.

**Audit logging.** Invitations, role changes, deactivation, reactivation and removal are logged with who and when,
and visible to administrators under Settings › Team & Access › Recent activity. Material and Content Bank changes are
logged in `mat_activity`.

## Recommended next steps (in order)

1. Run `supabase/v1-hardening.sql` (finding 1).
2. In the Anthropic Console, set a monthly spend limit for the API key used by the Hub (finding 2).
3. When the custom domain is live, restrict Edge Function CORS to it and add a Content-Security-Policy (findings 3–4).
4. Review the administrator list each semester (Settings › Team & Access) and remove people who have left.
