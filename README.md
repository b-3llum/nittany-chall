![Gapcheck: find the gap you'd get caught on in a real interview, then close it](.github/banner.png)

# Gapcheck (Team Pingu, Nittany AI Challenge)

Find the technical gap a Penn State student would get caught on in a real interview, prove it with a hands-on
exercise, and close it with drills and Penn State mentors. Live: https://app.opencoms.org

## What's in it
- **Onboarding** (`/start`): computed step queue (`lib/onboarding/registry.ts`), try-before-sign-up, anonymous progress claimed at sign-up.
- **Interview** (`/interview/[id]`): Gemini interviewer (streamed), voice via ElevenLabs (falls back to text), structured diagnosis.
  Built from a track or a pasted job posting (questions use the posting's skill names). Two styles: **internship**
  (plain-English basics, difficulty never climbs) and **standard**. Scoring: `readinessFrom()` in `lib/interview/panel.ts`.
- **Report / practice** (`/report/[id]`, `/practice/[id]`): curated exercises per gap + AI-generated drills, rubric grading, progress (first → best).
- **Mentors** (`/mentors`, `/u/[id]`): URL-state filters, live count, fair ranking (`lib/mentors/filters.ts`), requests + emails, pause/limit.
- **Roles**: student, mentor (admin-approved), faculty (aggregate, opt-in data only, groups of 3+), admin (`/admin`: approvals, reports, funnel, `/admin/questions`).
- **Emails**: branded template (`lib/email-template.ts`) via Resend; weekly reminders (`/api/cron/reminders`, Mondays).
- **Tracks** (10): JSON in `content/tracks/` (SOC analyst, offensive security, security engineering, software
  engineering, data science, AI/ML, cloud/DevOps, finance, IT support, supply chain). Question banks in
  `content/questions/`, internship basics in `content/questions/basics/`. Add a track = add a JSON + one line in `lib/content/tracks.ts`.
- **AI agents**: Gemini chat with model fallbacks, Luminal as the last fallback and for the agent team (posting
  ensemble, drill reviewer, report fact-check `lib/interview/factcheck.ts`, nightly question critic `lib/critic.ts`).
  Daily ceilings in `lib/budget.ts`; `AI_DISABLED=1` is the kill switch.

## Run locally
```
npm install
# .env.local needs DATABASE_URL (see .env.example). The test DB is reached through an SSH tunnel:
ssh -N -L 3307:127.0.0.1:3307 -i ~/gapcheck <user>@<server>   # server address: .deploy-target (git-ignored)
node scripts/migrate.mjs        # with DATABASE_URL set
npm run dev
```
Without `RESEND_API_KEY`, emails are printed to the console (and written to `MAILBOX_DIR` in dev).
With `AI_MOCK=1` (dev only) the AI is mocked and rate limits are off.

## Tests
```
npx vitest run                          # unit: onboarding, scoring, mentor ranking, prompts, guards, email escaping
npx playwright test e2e/flows.spec.ts   # end-to-end flows on localhost with AI_MOCK=1 (needs the tunnel)
npx tsx e2e/render-emails.mts           # screenshots of the last test emails in .mailbox/
```
`LATENCY=1` runs `e2e/latency.spec.ts` against the real AI. `DEMO=1` + `e2e/walkthrough.spec.ts` records the narrated
walkthrough (`promo/out/gapcheck-walkthrough-v2.mp4`).

## Scripts
- `scripts/metrics.ps1`: tester metrics from prod (excludes the admin and demo accounts).
- `scripts/pull-backups.ps1`: copies the encrypted nightly backups to `backups/` (git-ignored).
- `scripts/seed-demo.mjs`: demo account data. `scripts/regrade.mts`: re-grade exported transcripts offline.
- `scripts/gen-questions.mjs`: generate a track's question bank (writer + reviewer).
- `scripts/render-flyers.mts <kit.html>`: flyers to `marketing/`. `scripts/render-one-pager.mts`: the one-page summary
  (`marketing/one-pager.html` → `marketing/gapcheck-one-pager.pdf`). Promo videos: `promo/` (Remotion; script in `promo/src/lines.json`).

## Deploy
Commit, then `.\scripts\deploy.ps1` (builds on the server with Docker Compose: MySQL + app + Caddy, reached only through a Cloudflare Tunnel; no open web ports).
Server secrets live in `/opt/gapcheck/.env` (mirror: local `.env.production`, git-ignored). Env changes are not deployed:
edit the server `.env`, then `docker compose up -d app`.
Cron (`scripts/install-cron.sh`): nightly encrypted DB backup (14 days kept), weekly reminders, nightly question critic.

## Design rules
See `CLAUDE.md` and `.claude/skills/` (Emil Kowalski's design-engineering skills).
