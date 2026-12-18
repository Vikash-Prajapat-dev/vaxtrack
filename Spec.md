# VaxTrack: Child Immunisation Due Tracker Spec

Dec 13, 2026 · @Vikash

VaxTrack is a free, open-source immunisation register for clinics and small hospitals: record each child's vaccines, see who is due or overdue this week, and print a call list and a vaccination card.

## Build it in VS Code with Claude Code

Save this doc as `SPEC.md` in an empty folder, open the folder in VS Code, and paste the master prompt into Claude Code. Then paste the phase prompts one at a time.

### One-time setup (about 20 minutes)

1. Install **Node.js 20 LTS** or newer, **Git**, and **Docker Desktop** (on Windows, turn on WSL 2 when Docker asks).
2. Create an empty folder called `vaxtrack` and open it in VS Code.
3. Open the Export menu under this doc's title, choose Markdown, move the file into the folder and rename it `SPEC.md`.
4. Open Claude Code in VS Code (Claude icon in the sidebar, or Ctrl+Esc / Cmd+Esc).
5. Paste the **master prompt** and approve file edits and commands after reading them.
6. After each phase run `docker compose up -d`, open http://localhost:3011 and click around before the next phase.
7. Create an empty GitHub repo `vaxtrack` and ask Claude Code to push to it. You need this for Vercel.

### Master prompt (paste first)

```
You are building VaxTrack, a free open-source child immunisation register and
due-list tracker for Indian clinics and small hospitals. The complete spec is
in SPEC.md in this folder. Read all of SPEC.md before writing code.

Rules for the whole project:
- Use exactly the tech stack in SPEC.md (Next.js 15 App Router + TypeScript,
  Tailwind + shadcn/ui, Prisma + PostgreSQL 16, Auth.js credentials,
  next-intl en/hi, Zod, Vitest, Playwright, Docker Compose). No paid services.
- The app runs on port 3011.
- The vaccine schedule is DATA in prisma/seed/schedule.json (vaccine, dose,
  earliest age in days, recommended age, latest age, minimum gap from the
  previous dose). Do not hard-code dates in code. In the seed file put a clear
  comment: "Verify every row against the current Ministry of Health and
  Family Welfare Universal Immunisation Programme schedule before clinical
  use." Ask me to confirm the schedule contents in DECISIONS.md.
- Due-date maths are pure, unit-tested functions in src/lib/schedule.ts.
- A recorded dose is never deleted; an error is corrected with a new entry
  and a reason.
- Work in the phases in SPEC.md "Build phases". Do only Phase 1 now, then
  stop and tell me how to run and check it.
- Commit to git after each phase.
- Every API route checks the user's role on the server.
- Keep DECISIONS.md for unclear points; ask me only if a choice changes what
  the product does.

Start Phase 1 now.
```

### Phase prompts (one at a time)

```
Phase 2: Do Phase 2 from SPEC.md (auth, roles, clinic profile, schedule
import from the JSON file, vaccine stock list).
```

```
Phase 3: Do Phase 3 from SPEC.md (child registration, guardian details,
recording doses with batch and site). Write the Vitest tests for due,
overdue and minimum-gap rules first, then make them pass.
```

```
Phase 4: Do Phase 4 from SPEC.md (due and overdue lists, call list with
outcomes, defaulter follow-up, catch-up schedule suggestions).
```

```
Phase 5: Do Phase 5 from SPEC.md (vaccination card print, session-day sheet,
coverage and dropout reports, vaccine usage and wastage, CSV, audit log,
retention, backups).
```

```
Phase 6: Do Phase 6 from SPEC.md (landing page at /, demo mode for Vercel,
Hindi translations, PWA).
```

```
Phase 7: Do Phase 7 from SPEC.md (Playwright tests, GitHub Actions CI, README,
ADMIN_GUIDE.md, seed data). Run all tests, fix failures, then give me a
checklist to test by hand before showing it to a paediatrician.
```
Phase 8: Do Phase 8 from SPEC.md (check the latest code is pushed to my public
GitHub repo, deploy the landing page on Vercel and give me a public link, use
neon.tech if the demo needs a database, no email in the landing page footer,
and a humanised, interactive LinkedIn post saved to Notepad). Ask me before
using my accounts. Then tell me what is still pending.


### If something goes wrong

- Paste the exact error into Claude Code and say "fix this".
- If Docker will not start on Windows, ask: "set up the project to run without Docker using a local PostgreSQL install".
- If a session gets slow, start a new one: "Read SPEC.md and DECISIONS.md, check git log, and continue from the next unfinished phase".

## Publish the landing page on Vercel

The landing page lives at `/` in the same Next.js project. Vercel hosts it free. Real children's data never goes to Vercel: the public site runs in demo mode with invented data.

1. Push the code to GitHub (setup step 7).
2. On vercel.com sign in with GitHub, click **Add New > Project**, import the `vaxtrack` repo.
3. Framework preset: Next.js (auto-detected). Keep default build settings.
4. Add environment variables `DEMO_MODE=true`, `AUTH_SECRET` (random 32 characters) and `DATABASE_URL` from a free Neon or Supabase Postgres. Run `npx prisma migrate deploy` and the seed once from your PC against that database.
5. Click **Deploy**. In about two minutes you get `vaxtrack.vercel.app`.
6. Put the link in the GitHub repo description, README, resume and LinkedIn.
7. Every push to main redeploys automatically.

Demo mode rules: banner "Demo with sample data, do not enter real children's details"; nightly database reset; invented names only.

## Principles and tech stack

- **Free and self-hosted:** MIT licence, one `docker compose up -d`, runs on a 2 GB RAM PC.
- **Works without internet** on the clinic network.
- **The schedule is data:** it can be updated without changing code, and must be verified against the current official schedule.
- **Nothing is deleted:** a wrong dose entry is corrected by a new entry with a reason.
- **Hindi and English** screens and cards.
- **Privacy by design:** children's data needs extra care: minimum fields, guardian consent, role-based access, audit log, encrypted backups.

| Layer | Choice |
| --- | --- |
| Frontend | Next.js 15 (App Router) + TypeScript (strict) + Tailwind CSS + shadcn/ui |
| Backend | Route handlers and server actions; Zod validation |
| Database | PostgreSQL 16 via Prisma |
| Auth | Auth.js credentials (phone + password, bcrypt), roles on User |
| Printing | Browser print CSS: A5 vaccination card, A4 session sheet and call list |
| i18n | next-intl (en, hi) |
| Tests | Vitest, Playwright |
| Packaging | Dockerfile + docker-compose.yml: app, postgres, backup |
| Landing + demo | Vercel + Neon free Postgres |

| Env variable | Example | Purpose |
| --- | --- | --- |
| DATABASE\_URL | postgresql://vaxtrack:change-me@db:5432/vaxtrack | Database |
| AUTH\_SECRET | (random 32 bytes) | Session signing |
| APP\_URL | http://192.168.1.10:3011 | Links |
| DEMO\_MODE | false | true on Vercel |
| RETENTION\_YEARS | 10 | Years to keep records before offering anonymisation |
| BACKUP\_PASSPHRASE | (strong passphrase) | Encrypts nightly backups |

## Product spec

### 1. Problem and evidence

- WHO and UNICEF estimated that 1.6 million (16 lakh) children in India were "zero-dose", meaning they had not received even the first dose of a diphtheria-tetanus-pertussis vaccine, in 2023 (reported by [Deccan Herald, 15 Jul 2024](https://www.deccanherald.com/amp/story/india%2F16-lakh-indian-kids-missed-vital-vaccine-shots-in-2023-who-unicef-report-3105641)).
- Children who start but do not finish their course are a separate problem, usually called dropout. I did not find a current national figure for dropout in the pages I read, so this spec does not quote one; VaxTrack's own dropout report shows each clinic's figure.
- **The gap:** public programmes track children centrally, but a private clinic or small hospital usually records vaccines on a paper card and in a diary, with no list of who is due next week and no call list for those who missed a dose.

### 2. Users

| Role | What they do |
| --- | --- |
| Vaccinator / nurse (NURSE) | Registers children, records doses with batch and site |
| Doctor (DOCTOR) | Reviews schedule, catch-up plans, reactions |
| Front desk (DESK) | Registers, prints cards, works the call list |
| Admin (ADMIN) | Clinic profile, schedule data, vaccines, users |

### 3. Features

**MVP**

- Child registration: name, date of birth, sex, guardian name and phone, address (area only), optional ABHA number, birth weight (optional). Guardian consent tick box.
- Schedule from `schedule.json` (vaccine, dose number, earliest, recommended and latest age, minimum gap from previous dose), editable by admin through a CSV import.
- Record a dose: vaccine, dose number, date, batch number, expiry, site, given by; stock deducted if stock tracking is on.
- Per-child timeline showing each scheduled dose as DONE, DUE, OVERDUE or NOT YET DUE, computed from date of birth and the minimum-gap rule.
- Due this week and overdue lists with filters by vaccine and area; printable call list.
- Call outcomes: reached, will come on date, wrong number, moved away, refused (with reason); follow-up date.
- Catch-up helper: for a late child, suggest the earliest allowed date for each remaining dose using the minimum gaps (a suggestion for the doctor, not a prescription).
- Adverse event note against a dose (free text and severity), flagged for the doctor.
- Print: vaccination card (A5) in English and Hindi; session-day sheet listing who is expected.
- Vaccine stock: batch, expiry, opening quantity, used, wasted (with reason); low-stock and near-expiry warning.
- Reports: doses given per month, coverage of children registered, dropout between first and last dose of a course, defaulter count, wastage; CSV export.

**Later (v2+, do not build now)**

- Cold-chain temperature logging, SMS or WhatsApp reminders (same provider interface idea as AppointDesk), U-WIN or ABDM integration, outreach-session planning.

### 4. Data model

| Table | Fields |
| --- | --- |
| Clinic | id, name, address, phone, settings JSON |
| User | id, name, phone (unique), password\_hash, role (ADMIN, DOCTOR, NURSE, DESK), active |
| Child | id, reg\_no (unique), name, dob, sex, guardian\_name, guardian\_phone, area, abha\_number?, consent\_at, status (ACTIVE, MOVED, DECEASED, OPTED\_OUT), anonymised, created\_at |
| Vaccine | id, code, name, route, notes |
| ScheduleRow | id, vaccine\_id, dose\_no, earliest\_days, recommended\_days, latest\_days?, min\_gap\_days?, requires\_dose\_id?, active |
| Dose | id, child\_id, schedule\_row\_id, given\_on, batch\_id?, site, given\_by, notes, corrects\_dose\_id?, correction\_reason? |
| Batch | id, vaccine\_id, batch\_no, expiry, qty\_received, qty\_wasted, created\_at |
| AdverseEvent | id, dose\_id, description, severity, reported\_by, at |
| CallLog | id, child\_id, schedule\_row\_id?, called\_by, at, outcome, next\_follow\_up?, note |
| AuditLog | id, actor\_user\_id, action, entity, entity\_id, at, ip, meta JSON |

Rules:

- Status of each scheduled dose is computed, never stored: DONE if a non-corrected Dose exists; else NOT\_YET\_DUE before the earliest age; DUE from earliest age to recommended plus a configurable grace; OVERDUE after that; a dose is also not due until the minimum gap since the previous dose has passed.
- A dose given before the earliest age or before the minimum gap is recorded but flagged "invalid dose, repeat needed" for the doctor.
- Date maths use calendar days in Asia/Kolkata and are unit tested at month ends and leap years.
- Children's records are never deleted by staff; opt-out marks the record and hides it from lists.

### 5. Architecture

One Next.js app. Pure functions in `src/lib/schedule.ts` (status per dose, due lists, catch-up dates, validity of a given dose) and `src/lib/coverage.ts` (coverage and dropout). The schedule JSON is loaded into the database by the seed and by admin CSV import. A nightly job takes an encrypted `pg_dump` and recomputes due counts for the dashboard.

### 6. Screens

1. Login with language toggle.
2. Dashboard: due this week, overdue, stock warnings.
3. Register child; child page with timeline and record-dose panel.
4. Due and overdue lists; call list with outcome entry.
5. Session-day sheet and card print.
6. Vaccine stock and batches.
7. Reports and CSV.
8. Admin: clinic, schedule import, vaccines, users; audit log viewer.

### 7. APIs (JSON, Zod-validated)

| Method and path | Purpose | Who |
| --- | --- | --- |
| POST /api/auth/\[...nextauth\] | Log in / out | public |
| GET, POST, PATCH /api/children | Register and search | NURSE, DOCTOR, DESK, ADMIN |
| GET /api/children/:id/timeline | Computed schedule status | NURSE, DOCTOR, DESK |
| POST /api/children/:id/doses | Record dose | NURSE, DOCTOR |
| POST /api/doses/:id/correct | Correction entry | DOCTOR |
| GET /api/due?from&to&vaccine&area | Due and overdue list | NURSE, DESK, DOCTOR |
| POST /api/calls | Record call outcome | DESK, NURSE |
| GET, POST /api/batches | Stock | NURSE, ADMIN |
| GET /api/reports/(coverage, dropout, wastage), /api/export/doses.csv | Reports | DOCTOR, ADMIN |
| POST /api/admin/schedule/import | Replace schedule from CSV | ADMIN |

Errors return `{ error: { code, message } }` with HTTP 400, 401, 403, 404, 409 or 429.

### 8. Security and privacy

- Personal data: child's name, date of birth, sex, guardian name and phone, area, vaccine history, optional ABHA number. Because these are children's records, the clinic should treat them with extra care.
- Under India's Digital Personal Data Protection Act 2023, processing a child's personal data needs verifiable consent of the parent or lawful guardian. VaxTrack records the guardian's consent with a timestamp and a notice version, collects only what the register needs, supports export and delete requests, and keeps an audit log. Clinics should confirm the current rules with their own legal adviser.
- Lists printed for calls show first name and area only, not full address.
- bcrypt cost 12, httpOnly secure cookies, server-side role checks, security headers.
- Nightly encrypted backup kept 14 days.

### 9. Deployment

- **Clinic PC:** Docker Desktop or Ubuntu, 2 GB RAM. `git clone`, `cp .env.example .env`, `docker compose up -d`, `docker compose exec app npx prisma db seed`. Open `http://<server-ip>:3011`.
- **Landing page and demo:** Vercel with `DEMO_MODE=true`.
- **Seed:** demo clinic, the schedule from `schedule.json` (to be verified), 80 invented children at different ages with a realistic mix of complete, due and overdue.

### 10. Testing and acceptance

- Unit: status per dose at the exact earliest, recommended and grace boundaries, minimum-gap enforcement, invalid early doses, catch-up dates, month-end and leap-year dates, coverage and dropout maths.
- API: every route for each role.
- End to end (Playwright): register a newborn, record the birth doses, see the next dose due date, advance the system date and see it become overdue and appear on the call list, record the call, record the dose and see it leave the list; print the card.
- **Done means:** all tests pass in CI, clean `docker compose up -d`, due lists load in under 1 second for 5,000 children, screens work in Hindi, Lighthouse 90+ on the landing page.

### 11. Landing page (at `/`)

- **Hero:** "Never miss a due dose." Sub: "Free child immunisation register and call list for clinics." Buttons: Try the live demo, Install free. Visual: a due-this-week list and a vaccination card.
- **The problem:** 1.6 million zero-dose children in India in 2023 with the source link, and the paper-diary problem in small clinics.
- **How it works:** register the child, record doses, see who is due, call and follow up.
- **Features grid:** auto due dates, overdue and call lists, vaccination card print, stock and batch tracking, dropout and coverage reports, Hindi + English.
- **For whom:** paediatric clinics, nursing homes, maternity hospitals, urban health centres.
- **Privacy:** "Children's data stays on your own computer, with guardian consent recorded."
- **Install:** 3 commands and a link to ADMIN\_GUIDE.md. A note: "Verify the vaccine schedule against the current official one before use."
- **FAQ:** Is it free? Is the schedule up to date? Does it connect to U-WIN? Can I change the schedule?
- **Footer:** GitHub link, MIT licence, contact placeholder.
- **Design:** teal `#0F766E` and white, Inter / Noto Sans Devanagari, mobile-first.

### 12. Build phases

1. Scaffold, Prisma schema from section 4, Docker Compose, seed, health check.
2. Auth, roles, clinic profile, schedule import, vaccines.
3. Children, dose recording, schedule status maths with unit tests.
4. Due and overdue lists, call list, catch-up helper.
5. Card and session sheet print, stock, reports, CSV, audit log, backups.
6. Landing page, demo mode, Hindi translations, PWA.
7. Playwright tests, CI, README, ADMIN\_GUIDE.md, polish.
