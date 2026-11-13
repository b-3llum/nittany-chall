# Interview v3: a friendlier, adaptive, personal interview

Working plan and progress log. Each phase ships on its own (commit + deploy + tests green) so the product is never
half-built. Update the checkboxes as work lands; a new session should read this file first.

## Goals (from the team)

- Chill, human interview: the interviewer is a named professional with real-sounding experience who introduces
  themselves, explains the format, and starts with "tell me about yourself".
- Warm-up answers are not scored; a background agent turns them into a candidate profile (background, level,
  interests, confidence) that shapes the rest of the interview and future ones.
- Technical questions start easy, then adapt up or down to how the candidate is doing ("temperature").
- When stuck, the interviewer nudges toward the answer (graduated hints) instead of hammering the next question.
- Resume: upload, review and grade it; the interview asks about their projects and past experience.
- Job posting: paste a posting (or URL); get a prep brief with automated company/team research; run a mock interview
  built from that posting.
- Report: what they got right and wrong per question, and what to look into next.
- More questions in the bank, including easy basics and behavioral ones.

## Research notes (what the design is based on)

- Rapport building alone did not reduce applicant anxiety in a controlled study (Holtrop-style videoconference study of
  205 applicants); giving an agenda / transparency improved fairness perceptions. A short unscored warm-up buffers the
  scored part from first impressions. → Brief agenda + unscored warm-up, then consistent structured questions.
- Hints work best metered: general nudge first, more specific only if needed, never give the answer away; not too early.
  → Max 2 hint levels per question, tracked and shown in the report (hint use is information, not a penalty headline).
- Adaptive difficulty in practice: start medium/easy, step down after a weak answer, up after a strong one.
  → 3-level bank (basic / core / stretch); the next question is chosen from easier / same / harder candidates.
- Gemini supports Google Search grounding (`tools: [{ googleSearch: {} }]`) with source metadata → company research.

## Architecture

Agents per interview (all server-side, none add latency to the live voice):

| Agent | Model chain | When | Output |
|---|---|---|---|
| Interviewer | chat (lite, fast) | every turn, streamed | spoken reply + hidden tags |
| Director | deterministic code | before every turn | stage + next-question candidates in the prompt |
| Note-taker | agent | after each scored answer | per-question verdict, hit/missed points |
| Profiler | agent | after warm-up answers | candidate profile (merged across interviews) |
| Report panel | work/agent | interview end | combined diagnosis + warm-up/resume feedback + study list |
| Resume reviewer | work | on upload | parsed resume + grade + suggestions |
| Job analyst + researcher | work (+ Google Search) | on posting submit | role analysis, skill weights, prep brief with sources |

Interview stages (server-tracked from tags in the interviewer's output):
`intro → warmup (1 question + optional follow-up) → background (0-2 resume/job questions) → technical (n adaptive) → close ("any questions for me?") → end`

Hidden tags the interviewer emits (stripped before display/TTS):
- `[[W]]` opens the warm-up question · `[[R:<id>]]` a resume/job question · `[[Q:<id>]]` a technical question
- `[[HINT]]` a nudge was given · `[[CLOSE]]` asked for their questions · `[END_INTERVIEW]` done

## Phases

### Phase 1: persona, stages, warm-up, adaptive questions, hints, profile
- [x] Research notes
- [x] Interviewer personas: years, background, specialties, style, short bio (track JSON); profile card in the lobby
- [x] Session flow v3 (settings.flow = 3): director builds a per-turn brief (stage + the one planned next item)
- [x] Prompt v3: intro + agenda, warm-up, hint policy, close. Decision marker per reply: [[NEXT]] / [[STAY]] / [[HINT]] (mid-text id tags were unreliable with the lite model); any [[...]] is hidden; word-overlap fallback when the marker is missing
- [x] Adaptive selection: first question basic; level moves with the note-taker's score (≥4 up, ≤2 down). The director picks (the model chose poorly when offered easier/same/harder)
- [x] Profiler agent → `candidate_profiles` table (merged JSON), used in the interviewer prompt; claimed on sign-up; deleted with the account
- [x] UI: stage label in the header (Getting to know you / Your experience / Question n / Your questions); hints per question in the report
- [x] Report: intro pitch + experience story feedback, hints used, per-question right/wrong, "What to look into next"
- [x] Mock AI + e2e updated (13 flows); `scripts/sim-v3.mts` runs a real-AI interview with an AI student; deploy

### Phase 2: bigger question bank
- [x] +4 questions per skill (2 basics, 1 standard, 1 stretch) → 12 per skill, 192 total (77 L1 / 68 L2 / 47 L3)
- [x] Behavioral bank: 12 general questions, one per full interview when there's no resume/job question
- [x] Bank tests (ids unique, ≥3 basics and ≥2 stretch per skill, ≥3 points each)

### Phase 3: resume
- [x] Upload PDF (Gemini reads it) or paste text; parse to structured JSON; review + grade (1-10), fixes, bullet rewrites, fit per track
- [x] `resumes` table (text + structured + review + questions; no file kept); cascades with the account; privacy page updated
- [x] Profile page (/profile): resume review, questions you'll be asked, fit by track, what interviewers know, delete/forget
- [x] Interview background stage asks up to 2 resume questions (a project + an experience) fitting the track, rotating across interviews

### Phase 4: job posting → prep brief → targeted interview
- [x] Paste posting text (+ optional link, read by Gemini's URL tool, never fetched by our server); analyze: company, role, level, skills, closest track + skill weights, likely questions
- [x] Research brief via Google Search grounding (runs in the background; page refreshes itself): company, team, interview process, what to prepare, questions to ask, sources
- [x] `job_targets` table; Job prep pages (/jobs, /jobs/[id]) with your readiness on the skills the job leans on
- [x] Interview from a job: skills weighted by the posting, one posting-specific question + one resume question in the background stage, interviewer frames it as that role, report speaks to readiness for it

### Phase 5: polish
- [x] "What to look into next" on the report: 3-5 specific topics with why, each a search link
- [x] Home "Make it personal" panel (resume + job prep), landing copy, phone + dark checks (fixed a sideways overflow on phone home: grid columns now min-w-0), final deploy

## Log
- 2026-11-13: plan written; starting Phase 1.
- 2026-11-13: Phase 5 shipped. All phases done.
- 2026-11-13: Phase 4 shipped. Real-AI check on a Penn State ISO internship posting: analysis 10s, research 6s with 4 sources.
- 2026-11-13: Phase 3 shipped. Real-AI check on a generated PDF: extraction 5s, review 12s, specific fixes and project questions.
- 2026-11-13: Phase 2 shipped (192 questions + 12 behavioral).
- 2026-11-13: Phase 1 shipped. Real-AI sims (cyber/SWE, mini/full, weak/strong student): replies start in 0.5-1.3s, flow follows the director every turn, hints land when the student is unsure.
