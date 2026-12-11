@AGENTS.md

# Gapcheck (Team Pingu): working notes

- Plan and scope: `PLAN.md`. Deploy: commit, then `.\scripts\deploy.ps1` (server address in `.deploy-target` or `$env:GAPCHECK_SERVER`, both private; see `CLAUDE.local.md`).
- UI work follows the design-engineering skills in `.claude/skills/` (Emil Kowalski): use `emil-design-eng` / `animate`
  for motion, `mobile-native` for touch/phone behavior, `break-ui` for edge-case data, `review-animations` before shipping.
- Motion tokens live in `app/globals.css` (`--ease-out`, `--ease-in-out`, `--ease-drawer`, `.press`, `.enter`, `.sheet`).
  Animate only `transform`/`opacity`; never `ease-in`; UI motion under 300ms; gate hover with `(hover: hover)`.
- Plurals and dates: `lib/format.ts` (`plural`, `shortDate`). Never hand-write `x === 1 ? "" : "s"`.
- Secrets: `.env.production` (git-ignored) mirrors the server's `/opt/gapcheck/.env`. Never put keys in `.env.example`.
