# Product Plan: Team Pingu, Nittany AI Challenge (Prototype phase)

> Status: **Approved and built** (original plan, kept for reference). Product name: **Gapcheck** ([Product] below).
> Deadline: **Fri Dec 11, 2026**. Live at https://app.opencoms.org. Current feature list: README.md.
>
> Changes since this plan: 10 tracks (not 2), job-posting interviews, internship mode, Luminal agent team, Cloudflare Tunnel in front of Caddy.

---

## 1. One-liner

**[Product] finds the exact technical gap a Penn State student would get caught on in a real interview, proves it with a hands-on exercise, and connects them to the practice and the Penn State people who can close it.**

Pitch angle: it's not "another AI mock interview". It's a **learning-gap diagnosis** tool for Education. Interviews are just the most honest test of what a student actually learned.

### What makes it different
1. **Hands-on exercises**: real-looking logs, emails, code. Students have to *do* the work, not just talk about it.
2. **Voice-first interview** that feels like a real phone screen and pushes back on vague answers.
3. **Gap diagnosis, then a fix loop**: learn, then fresh drills, with measured improvement (score 4 → 7).
4. **Penn State network**: students, alumni mentors and faculty on one platform, with mentors matched to the student's specific gap.

---

## 2. Users & roles

| Role | Gets | Gives |
|---|---|---|
| **Student** | Interviews, exercises, gap reports, progress, mentor matches | Feedback, testimonials |
| **Mentor** (alum / volunteer) | A way to help that takes 15 minutes, not 15 hours | Expertise areas, limited availability |
| **Faculty** | Aggregate view of the skill gaps across their students (opt-in by students) | Endorsement, student referrals |
| **Admin** (you) | Approve mentors, moderate reports, see metrics | n/a |

---

## 3. Scope for Dec 11

**In**
- Landing page, onboarding (student, mentor and faculty paths), email sign-up and sign-in
- 2 tracks: **Cybersecurity (SOC Analyst)** and **Software Engineering**
- Voice + text interview, hands-on exercise, gap report, learn/practice/mentor tabs
- Progress dashboard (history of sessions, scores over time)
- Profiles for all roles; mentor search with filters; connection requests with email notification
- Admin page: approve mentors, view reports, view metrics
- Deployed at `https://app.opencoms.org`

**Out (show as "Coming soon" or in the pitch roadmap)**
- In-app chat/messaging, feed/posts, more tracks, faculty class dashboards beyond basic, mobile app, payments, Penn State SSO

---

## 4. Core journeys

**Student, first visit (no account)**
`Landing → Pick track → 4 quick questions → 3-min voice mini-interview → mini-report (teaser) → "Save your report" → sign up → full report + home`

**Student, returning**
`Home → (Continue plan | New full interview | Practice drill | Find a mentor) → report → progress updates`

**Mentor**
`Landing "Become a mentor" → sign up → profile (role, company, PSU program, grad year) → expertise (tracks + gaps) → availability (requests/month) → consent → pending approval → approved → receives requests by email → accept/decline`

**Faculty**
`Sign up → department, courses → home: aggregate gap stats for students who opted in`

---

## 5. Onboarding (adapted from the Duolingo reference)

Rules: one question per screen, every answer changes something visible, honest progress ("4 quick questions" = 4), "Not now" on every ask, **value before sign-up**, resumable (state saved per step).

The step list is **computed** from answers (registry + eligibility), never a hard-coded index.

### Student path

| # | Step | Kind | Writes | What it changes |
|---|---|---|---|---|
| 1 | Who are you? | choice | `role` | Which path (student / mentor / faculty) |
| 2 | Pick your track | choice | `trackId` | Interview content, exercises, mentors |
| 3 | "4 quick questions" | info | n/a | Sets the length contract |
| 4 | Year | choice | `year` (1st–4th, grad, recent grad) | Difficulty baseline, copy |
| 5 | Goal | choice | `goal` (internship / full-time / switching) | Interview framing, home copy |
| 6 | Next interview | choice | `timeline` (≤2 wks / this semester / later / none yet) | Weekly plan intensity |
| 7 | Experience | choice | `experience` (never / a few / many) | Interviewer strictness, first question |
| 8 | Practice pledge | choice | `pledge` (1 / 2 / 3 per week / not now) | Reminders, streak copy |
| 9 | Ready | info | n/a | "Your mini-interview takes about 3 minutes" + mic permission pre-frame |
| 10 | Mini-interview (voice, 2 questions) | lesson | `firstSession` | **Value delivered** |
| 11 | Mini-report | reward | n/a | Shows top gap teaser + score |
| 12 | Save your report | auth | `account` | Sign-up (email + password), "Maybe later" allowed |
| 13 | Reminders opt-in | permission | `reminders` | Weekly email nudges |
| 14 | Home | n/a | n/a | Echoes answers: "Your interview is in 2 weeks, so here's this week's plan" |

Mic permission: pre-frame screen first; if denied, the interview falls back to text with no dead end.

### Mentor path
Role → Sign up → Profile (name, title, company, PSU program, grad year, LinkedIn) → Expertise (tracks, gaps; multi-select) → Availability (requests per month: 1/2/4) → Consent and code of conduct → "Pending approval" screen.

### Faculty path
Role → Sign up → Department + courses → Consent and code of conduct → Home.

---

## 6. Interview engine

**Flow:** `onboarding context → interviewer (Gemini) asks → student answers (voice/text) → push-back or next question → END → diagnosis (structured JSON) → hands-on exercise on weakest gap → grade (rubric JSON) → report`

**Voice loop (our own pipeline, turn-based with automatic end-of-speech):**
```
browser mic (voice activity detection) → ElevenLabs Speech-to-Text
   → Gemini (interviewer persona, streamed) → ElevenLabs TTS (streamed audio) → speaker
```
- Target: about 2–3 s from end of speech to interviewer voice.
- Text box always available; transcript shown live.
- Why not a fully managed voice agent: we need tight control of the end-of-interview logic, grading and transcripts. Our own loop is simpler to debug. (Fallback option if latency is bad: ElevenLabs Agents platform with Gemini as its LLM.)

**AI outputs are structured (JSON schemas):** `Diagnosis`, `Grade`, `Drill`, `OutreachDraft`. Gap keys are validated against the track; on bad output we retry once, then fall back to safe defaults.

**Modes**
| Mode | Length | When |
|---|---|---|
| Mini | 2 questions, about 3 min | Onboarding (before sign-up) |
| Full | 4 questions + follow-ups, about 12 min | Logged-in |
| Drill | 1 exercise, about 5 min | From report / home plan |

---

## 7. Track content

Stored as versioned JSON in the repo (`content/tracks/*.json`), seeded into MySQL. Each track has:
- `role`, `interviewer` persona
- `gaps` (key, name, description, sample questions, resources, YouTube search query)
- `exercises` (scenario, artifact, task, rubric, gap)

| Track | Gaps (~8) | Exercise types |
|---|---|---|
| Cybersecurity: SOC Analyst | Done (8 gaps, 8 exercises; reuse) | Logs, headers, detection rules, IR plans |
| Software Engineering | DS&A, complexity, debugging, testing, Git, APIs/HTTP, SQL, system design basics | Find-the-bug, read-the-stack-trace, write-a-test, fix-the-query, design-a-small-API |

New drills are generated by AI per gap (with rubric) so practice never runs out.

**Expansion path (pitch roadmap):** Data Sciences → IST → Supply Chain/MIS → Engineering, Nursing, Finance (non-tech interviews with case exercises).

---

## 8. Mentor search (adapted from the Airbnb reference)

- **URL is the state:** `/mentors?track=cybersecurity&gaps=active_directory&available=true` can be shared, and the back button works.
- **Filter registry, defined once:** each filter declares its URL key, label, type and query compile. The UI, parser and SQL all come from it.

| Filter | Type |
|---|---|
| Track | single |
| Skill / gap | multi (AND) |
| Role (alum / faculty / volunteer) | multi |
| Company | text |
| Grad year range | range |
| Available now | bool |

- **Quick chips** ("Matches my gap", "Available now", "Alumni") + **All filters panel** with a live count ("Show 12 mentors") + **removable pills** + scoped "Clear all".
- **Never zero results:** relax filters and label them "Close matches".
- **Ranking:**
  ```
  score = 0.45·gap_match + 0.20·responsiveness + 0.15·rating_shrunk
        + 0.10·availability_left + 0.10·new_mentor_boost
  then diversify: spread requests so no mentor gets overloaded (respect monthly cap)
  ```
  `rating_shrunk = avg · n/(n+5)`. Cold start: neutral.

**Connections:** student sends request (with AI-drafted note they edit) → mentor gets email (Resend) → accept reveals contact/LinkedIn to student → both rate the interaction (optional). Report and block on every profile; mentors are **manually approved** (verified badge).

---

## 9. Data model (MySQL 8)

```
users(id, email, password_hash, email_verified_at, role[student|mentor|faculty|admin], status, created_at)
sessions / accounts / verifications           -- managed by Better Auth
profiles(user_id PK, display_name, avatar_url, headline, psu_program, grad_year, year, linkedin_url, bio, visibility)
student_prefs(user_id PK, track_id, goal, timeline, experience, pledge, reminders, onboarding_json)
mentor_profiles(user_id PK, title, company, kind[alum|faculty|volunteer], monthly_cap, approved_at, approved_by, responsiveness, rating_avg, rating_n)
mentor_expertise(user_id, track_id, gap_key)  PK(user_id, track_id, gap_key)
faculty_profiles(user_id PK, department, courses_json)

tracks(id PK, name, role, enabled, content_version)
gaps(track_id, gap_key, name, description)     PK(track_id, gap_key)
exercises(id PK, track_id, gap_key, title, body_json, source[curated|generated])

interview_sessions(id, user_id NULL, anon_id NULL, track_id, mode[mini|full], status, started_at, ended_at)
interview_turns(id, session_id, idx, speaker[interviewer|candidate], text, audio_ms, created_at)
diagnoses(session_id PK, primary_gap, readiness, summary, strengths_json, gap_scores_json)
attempts(id, user_id, exercise_id, session_id NULL, answer_text, score, grade_json, created_at)

connection_requests(id, student_id, mentor_id, gap_key, message, status[pending|accepted|declined|expired], created_at, responded_at)
ratings(id, request_id, rater_id, stars, comment)
reports(id, reporter_id, target_user_id, reason, status, created_at)

events(id, anon_id, user_id NULL, session_id, name, props_json, created_at)   -- funnel + validation metrics
```
Anonymous mini-interview data is attached to the new account on sign-up (`anon_id` → `user_id`).

---

## 10. Architecture & stack

```
Ubuntu cloud server
├── Caddy (reverse proxy, automatic HTTPS) → app.opencoms.org
├── Next.js app (Docker)  ── UI + API routes + server actions
│     └── /lib core: onboarding registry, interview engine, grading, mentor search/ranking (pure TS, unit-tested)
└── MySQL 8 (Docker volume, nightly backup)
External: Gemini API · ElevenLabs (STT/TTS) · Resend (mail.opencoms.org)
```

| Concern | Choice |
|---|---|
| Framework | Next.js (App Router), TypeScript strict |
| Styling | Tailwind + design tokens (Pentagram-derived) |
| DB access | Drizzle ORM + migrations |
| Auth | Better Auth: email/password, email verification, password reset, roles |
| Validation | Zod (also used for AI JSON schemas) |
| AI | `@google/genai` (server-only) |
| Voice | ElevenLabs STT + streaming TTS; browser VAD |
| Email | Resend + React Email templates |
| Tests | Vitest (core logic), Playwright (3 happy paths) |
| Deploy | Docker Compose; `git pull && docker compose up -d --build` |

API keys live only on the server (`.env`), never in the browser.

```
app/
  (marketing)/page.tsx            landing
  onboarding/[step]/page.tsx      computed steps
  interview/[sessionId]/page.tsx  voice + text interview
  report/[sessionId]/page.tsx
  practice/[exerciseId]/page.tsx
  mentors/page.tsx                search (URL state)
  u/[id]/page.tsx                 profiles
  home/page.tsx                   dashboard
  admin/page.tsx
  api/...                         voice, ai, auth
lib/
  onboarding/  interview/  grading/  mentors/  db/  ai/  voice/  email/
content/tracks/*.json
```

---

## 11. Design (from the Pentagram reference, adapted for an app)

- One family: **Inter Tight** (free). Weights: 350–400 for headings and body; **500 only for buttons and labels** (an app needs clear actions).
- Hierarchy from **size + whitespace**; text width capped at about 65 characters.
- Colors: ink `#1A1A1A`, secondary `#767676`, hairlines `#E3E4E5`, paper white; **one accent** (Penn State navy `#1E407C`), plus semantic green/red for scores only. Dark mode supported.
- Spacing scale and 600/800/1040 breakpoints as in the reference; mobile-first (students will use phones).
- Accessibility: 16px body minimum, AA contrast, keyboard navigation, captions/transcript for all voice.

---

## 12. Metrics (the proof for the judges)

Logged as events, shown on the admin page:
- Onboarding funnel: landing → mini-interview finished → sign-up
- Sessions per student; **score improvement** first exercise vs. latest drill on the same gap
- "Would this help you prepare?" rating (1–5) + quotes
- Mentor requests sent / accepted

Target before Dec 11: **10+ real Penn State students** tested it, with an average improvement and quotes.

---

## 13. Privacy & safety

- Consent screen at sign-up; transcripts stored for the student's own progress; "Delete my data" in settings.
- Faculty see **aggregate** data only, and only from students who opt in.
- Mentors manually approved; report/block everywhere; code of conduct accepted by all.
- No real company names in generated exercises; documentation IP ranges and `.example` domains only.
- AI output is labeled as AI feedback, not an official evaluation.

---

## 14. Timeline

| Week | Dates | Deliverables |
|---|---|---|
| **1** | Nov 12–18 | Server + DNS + HTTPS live; Next.js skeleton, MySQL, Drizzle, Better Auth + Resend; design tokens; onboarding engine + student screens |
| **2** | Nov 19–25 | Interview engine (text, then voice); Cyber track ported; diagnosis, exercise, grading, report; anonymous → account claim |
| **3** | Nov 26–Dec 2 *(Thanksgiving)* | SWE track content; practice drills; home/progress; profiles; mentor/faculty onboarding; mentor search + requests; admin |
| **4** | Dec 3–8 | **User testing with 10+ students**; fix top issues; polish; metrics page. **Feature freeze Dec 8** |
| — | Dec 9–11 | Demo video, entry write-up, screenshots, submit by Dec 11 |

---

## 15. Risks

| Risk | Mitigation |
|---|---|
| Voice latency or browser issues | Text fallback always works; test on Chrome, Safari and mobile early (week 2) |
| AI gives bad JSON or wrong gap | Zod-validated schemas, retry, safe defaults |
| No real mentors by demo | Start recruiting **now** (Career Services, LinkedIn alumni); minimum 3 approved |
| Too few testers | Book 10 students for Dec 3–6 now (classmates, clubs like Competitive Cyber / ACM) |
| Solo workload | Strict scope above; anything new goes to "roadmap" |
| API costs | Gemini Flash + ElevenLabs Flash models; per-user daily limits |

---

## 16. What you need to provide

1. **Cloud server** (Ubuntu 24.04, 2 vCPU / 4 GB): check Azure for Students credit first. Give me SSH access or run the commands I give you.
2. **DNS**: add the records I'll list for `app.opencoms.org` and Resend (`mail.opencoms.org`).
3. **Keys** in the server `.env` (never in chat): Gemini, ElevenLabs, Resend.
4. **Product name** (for branding before week 4).
5. **People**: 3–5 real mentors, 10+ student testers, ideally 1 faculty member to endorse.

---

## 17. Decisions needed now

- [ ] Approve this scope and timeline
- [ ] Approve the stack (Next.js + MySQL/Drizzle + Better Auth + Resend + Gemini + ElevenLabs)
- [ ] Which cloud provider (Azure for Students / DigitalOcean / Hetzner)
- [ ] Remove the old Streamlit prototype from the folder (its content gets reused)
