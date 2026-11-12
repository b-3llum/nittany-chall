# Gapcheck (Team Pingu, Nittany AI Challenge)

Find the technical gap a Penn State student would get caught on in a real interview, prove it with a hands-on
exercise, and close it with drills and Penn State mentors. Live: https://app.opencoms.org

## What's in it
- **Onboarding** (`/start`): computed step queue (`lib/onboarding/registry.ts`), try-before-sign-up, anonymous progress claimed at sign-up.
- **Interview** (`/interview/[id]`): Gemini interviewer (streamed), voice via ElevenLabs (falls back to text), structured diagnosis.
- **Report / practice** (`/report/[id]`, `/practice/[id]`): curated exercises per gap + AI-generated drills, rubric grading, progress (first → best).
- **Mentors** (`/mentors`, `/u/[id]`): URL-state filters, live count, fair ranking (`lib/mentors/filters.ts`), requests + emails, pause/limit.
- **Roles**: student, mentor (admin-approved), faculty (aggregate, opt-in data only), admin (`/admin`: approvals, reports, funnel).
- **Emails**: branded template (`lib/email-template.ts`) via Resend; weekly reminders (`/api/cron/reminders`, Mondays).
- **Tracks**: JSON in `content/tracks/` (Cybersecurity, Software Engineering). Add a track = add a JSON + one line in `lib/content/tracks.ts`.

## Run locally
```
npm install
# .env.local needs DATABASE_URL (see .env.example). The test DB is reached through an SSH tunnel:
ssh -N -L 3307:127.0.0.1:3307 -i ~/digit root@<droplet-ip>
node scripts/migrate.mjs        # with DATABASE_URL set
npm run dev
```
Without `RESEND_API_KEY`, emails are printed to the console (and written to `MAILBOX_DIR` in dev).

## Tests
```
npx vitest run          # unit: onboarding queue, mentor ranking, prompts, email escaping
npx playwright test     # end-to-end: 10 flows on localhost with AI_MOCK=1 (needs the tunnel)
npx tsx e2e/render-emails.mts   # screenshots of the last test emails in .mailbox/
```

## Deploy
Commit, then `.\scripts\deploy.ps1` (builds on the droplet with Docker Compose: MySQL + app + Caddy/HTTPS).
Server secrets live in `/opt/gapcheck/.env` (mirror: local `.env.production`, git-ignored).
Cron (`scripts/install-cron.sh`): nightly DB backup (14 days kept), weekly reminders.

## Design rules
See `CLAUDE.md` and `.claude/skills/` (Emil Kowalski's design-engineering skills).
