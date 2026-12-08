# Branded Supabase email templates

Paste these into Supabase › Authentication › Email Templates. They use Supabase's template variables
(`{{ .ConfirmationURL }}`, `{{ .Token }}`), so don't change the parts in double braces.

| File | Template | Suggested subject |
|---|---|---|
| `invite.html` | Invite user | You're invited to the ABG Impact Hub |
| `magic-link.html` | Magic Link | Your ABG Impact Hub sign-in code |

The logo loads from the Hub's public address; update it if the custom domain changes.
Send yourself a test (invite your own second address) after pasting.

These have not been applied to the live project; applying them needs dashboard access.
