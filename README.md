# Secret Santa — Netlify app

A small Secret Santa draw app. Add participant first names and email addresses, enter the organiser's email, and make the draw. Each participant receives only their own match. The organiser receives a PDF of all assignments.

## Requirements

- Node.js 20 or newer
- A Netlify account
- A Resend account and a verified sending domain/address

## Configure email

1. Create a Resend account at https://resend.com and verify a domain you control.
2. In Netlify, open **Site configuration → Environment variables** and add:
   - `RESEND_API_KEY`: your Resend API key
   - `FROM_EMAIL`: a sender using your verified domain, for example `Secret Santa <santa@example.com>`
3. Never put the API key in `app.js` or any other browser-side file.

## Run locally

```bash
npm install
npx netlify dev
```

For local email testing, create a `.env` file using `.env.example` and enter your own values. Do not commit `.env`.

## Deploy

1. Push this folder to a Git repository.
2. In Netlify, choose **Add new site → Import an existing project** and connect the repository.
3. Netlify detects `netlify.toml`. The publish directory is the project root and the serverless function is in `netlify/functions`.
4. Add the two environment variables above, then deploy.

## Draw behaviour and privacy

- Supports 2–100 participants.
- Every participant gives to exactly one other participant and receives from exactly one participant.
- Nobody is assigned themselves. The draw uses a cryptographically random single-cycle permutation.
- Participant email addresses must be unique.
- The draw is generated in the Netlify function and is not stored in a database. The full assignment list is sent only to the admin email as a PDF.
- Participant emails are sent individually. If an email provider request fails, the page reports the number of failed participant deliveries. The app does not save or expose the assignment list for a retry; make a fresh draw only if you are comfortable notifying everyone of new matches.

## Important

A successful email API response means Resend accepted the message; it does not guarantee inbox delivery. Check Resend's logs for bounces or delivery issues. The admin PDF is confidential and should not be shared with the group.
