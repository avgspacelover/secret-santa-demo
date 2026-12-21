
# Secret Santa — Netlify app

A small Secret Santa draw app. Add participant first names and email addresses, then generate a confidential admin PDF that downloads directly in the browser. Participant emails are optional and disabled by default.

## Requirements

- Node.js 20 or newer
- A Netlify account

## Default mode: PDF only

No email provider or environment variables are needed.

Leave **Optionally email each participant their match** unchecked, then make the draw.

The admin PDF downloads directly to the organiser's device.

## Optional participant email delivery

If you want to enable participant emails, configure Resend:

1. Create a Resend account at https://resend.com and verify a domain you control.
2. In Netlify, open **Project configuration → Environment variables** and add:
   - `RESEND_API_KEY`: your Resend API key
   - `FROM_EMAIL`: a sender using your verified domain, for example `Secret Santa <santa@example.com>`
3. Redeploy the site.
4. Enable the email checkbox before making a draw.

Never put the API key in `app.js` or any other browser-side file.

The admin PDF downloads whether or not optional participant email delivery is enabled.

## Run locally

```bash
npm install
npx netlify dev
```

## Deploy

1. Push this folder to your Git repository.
2. In Netlify, connect the repository.
3. Netlify detects `netlify.toml`. The publish directory is the project root and the serverless function is in `netlify/functions`.
4. No environment variables are required for PDF-only use.

## Draw behaviour and privacy

- Supports 2–100 participants.
- Every participant gives to exactly one other participant and receives from exactly one participant.
- Nobody is assigned themselves. The draw uses a cryptographically random single-cycle permutation.
- Participant email addresses must be unique.
- The draw is generated in the Netlify function and is not stored in a database.
- By default, no emails are sent. The admin PDF is returned as a downloadable file.
- Optional participant emails use Resend only when the organiser explicitly enables the checkbox and configures the required environment variables.
- The admin PDF is confidential and should not be shared with the group.
