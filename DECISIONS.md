# Decisions and open questions

## Please confirm: the vaccine schedule

`prisma/seed/schedule.json` is a **draft**. Do not use it clinically until a
doctor has checked every row against the current Ministry of Health and Family
Welfare Universal Immunisation Programme schedule.

Source used: the National Immunization Schedule PDF on nhm.gov.in (file
metadata dated 2020), retrieved 2026-12-18. mohfw.gov.in refused access.

Ages are in days. "Latest" is the last age at which the dose may be given; a
dash means none is set.

| Dose | Earliest | Recommended | Latest | Min gap | After |
| --- | --- | --- | --- | --- | --- |
| BCG | 0 | 0 | 365 | - | - |
| Hep B birth | 0 | 0 | 1 | - | - |
| OPV 0 | 0 | 0 | 15 | - | - |
| OPV 1 | 42 | 42 | 1825 | - | - |
| OPV 2 | 70 | 70 | 1825 | 28 | OPV 1 |
| OPV 3 | 98 | 98 | 1825 | 28 | OPV 2 |
| OPV booster (dose 4) | 486 | 486 | 1825 | 180 | OPV 3 |
| Penta 1 | 42 | 42 | 365 | - | - |
| Penta 2 | 70 | 70 | 365 | 28 | Penta 1 |
| Penta 3 | 98 | 98 | 365 | 28 | Penta 2 |
| Rota 1 | 42 | 42 | 365 | - | - |
| Rota 2 | 70 | 70 | 365 | 28 | Rota 1 |
| Rota 3 | 98 | 98 | 365 | 28 | Rota 2 |
| fIPV 1 | 42 | 42 | - | - | - |
| fIPV 2 | 98 | 98 | - | 56 | fIPV 1 |
| fIPV 3 | 270 | 270 | - | 56 | fIPV 2 |
| PCV 1 | 42 | 42 | - | - | - |
| PCV 2 | 98 | 98 | - | 56 | PCV 1 |
| PCV booster (dose 3) | 270 | 270 | - | 56 | PCV 2 |
| MR 1 | 270 | 270 | 1825 | - | - |
| MR 2 | 486 | 486 | 1825 | 28 | MR 1 |
| JE 1 (off) | 270 | 270 | - | - | - |
| JE 2 (off) | 486 | 486 | - | 28 | JE 1 |
| DPT booster 1 | 486 | 486 | - | 180 | Penta 3 |
| DPT booster 2 | 1825 | 1825 | - | 180 | DPT booster 1 |
| Td 10 years | 3650 | 3650 | - | - | - |
| Td 16 years | 5840 | 5840 | - | - | - |

### What did not come from the source file

- [ ] **Every minimum gap.** The file gives due ages only.
- [ ] **fIPV 3** at 9 months. Seen only on third-party sites.
- [ ] **PCV for every state.** The 2020 file limits it to selected states.
- [ ] **Earliest age** is taken to be the due age for every row.
- [ ] **Month and year ages** as fixed days (9 months = 270, 16 months = 486,
      year = 365), so they drift a few days from calendar birthdays.
- [ ] **Missing maximum ages** (fIPV, PCV, JE, DPT, Td). Add any your
      programme applies, otherwise a late child stays overdue for good.

### Questions for the clinic

1. **Windows such as "9-12 months" or "16-24 months":** the draft treats the
   start of the window as the recommended age, so a child is overdue 7 days
   (the grace period) after it opens. The alternative is overdue only after the
   window closes. Which do you want? *Please answer before Phase 3.*
2. **Penta and Rota "till one year of age":** the draft stops all three doses
   at 1 year. Should a series started before 1 year be allowed to finish
   later? *Please answer before Phase 3.*
3. **JE** is for endemic districts only, so it is loaded switched off. Is your
   district endemic?
4. **Vitamin A, HPV and Td in pregnancy** are not included. Should Vitamin A or
   HPV be tracked? (HPV would need a sex-specific rule.)

## Decisions made

| Topic | Decision | Why |
| --- | --- | --- |
| Demo children | Seeded only with `SEED_DEMO_DATA=true` or `DEMO_MODE=true` | A real register must not fill with fake children that cannot be deleted |
| Re-running the seed | Never overwrites an existing schedule or clinic | It must not undo an admin's changes |
| Append-only doses | A database trigger rejects UPDATE and DELETE on `dose` | Holds even if application code has a bug |
| Grace period | 7 days, stored in clinic settings | The spec says configurable but gives no value |
| `/api/health` | No login or role check; returns no data | Docker needs it before anyone can log in. The one exception to the role-check rule |
| Extra columns | `child.birth_weight_grams`, `child.consent_notice_version`, `dose.created_at` | Sections 3 and 8 need them; section 4 omits them |
| Language | Stored in a cookie, no `/hi` URLs | Keeps `/` free for the landing page |
| Fonts | Inter or Noto Sans Devanagari if installed, else system font | No internet needed. Bundling the fonts can come in Phase 6 |
| Spec file name | The file is `Spec.md` | Refers to the same document the prompt calls SPEC.md |
| Database port | 5470 on this computer (`DB_PORT`), reachable from this computer only | 5432 is often taken by another PostgreSQL |

## Phase 2 decisions

| Topic | Decision | Why |
| --- | --- | --- |
| First admin | Created by the seed from `ADMIN_PHONE` and `ADMIN_PASSWORD` | No default password ships with the app |
| Wrong passwords | Account locks for 15 minutes after 5 | Stops guessing. A side effect: someone on the network could lock a colleague out for 15 minutes |
| Secure cookies | `Secure` only when the app is opened over HTTPS | A clinic LAN is usually plain HTTP, where Secure cookies would block all sign-in. **Over plain HTTP, others on the network can read passwords and records.** Put HTTPS in front if the network is shared |
| Sessions | 12 hours; role and active state read from the database on every request | Deactivating a user takes effect at once |
| Schedule import | CSV upload or the `schedule.json` file, always previewed first | The spec asks for CSV, the Phase 2 prompt for JSON |
| Rows missing from an import | Switched off, never deleted | Recorded doses point at them |
| Doctor and schedule | Can view and download, not change | Section 2: the doctor reviews, the admin edits |
| Stock | List and add batches. Recording wastage comes in Phase 5 | Phase 2 asks for the stock list |
| Own password | Every user can change it | Otherwise the admin knows everyone's password |
| Audit | Sign-ins and admin changes are logged now; the viewer comes in Phase 5 | History cannot be added afterwards |

## Phase 3 decisions

Questions 1 and 2 above were not answered before Phase 3, so **the draft answers
apply**: overdue 7 days after a window opens, and Penta and Rota stop at 1 year.
Both come from the schedule data, so changing them needs no code.

| Topic | Decision | Why |
| --- | --- | --- |
| "Too late to give" | A fifth status for a dose not given by its latest age | The spec lists four; without it a missed birth dose stays overdue for good |
| Invalid dose | Recorded and flagged; does not count; the dose shows as due again | The spec says "repeat needed" |
| Repeat gap | The dose's own minimum gap, else 28 days (clinic setting) | **Ask the doctor.** The spec gives no interval for a repeat |
| Previous dose can no longer be given | The next one opens by age (DPT booster after a missed Penta course) | Otherwise it is blocked for good. **Ask the doctor** |
| Previous dose not recorded | The next one is not due; recording it anyway is not flagged | It may have been given elsewhere and not copied in yet |
| Dose given after the latest age | Counts, with a note | The spec flags only early doses |
| "This dose was never given" | A correction marked `cancelled`; stock is returned | A plain replacement cannot say this |
| Doses from the family's card | Marked "given elsewhere"; no batch, no stock taken | They did not come from this clinic's stock |
| Batch count already at zero | The dose is still recorded, with a warning | The child has had the vaccine, whatever the count says |
| Registration number | Generated: `VT-000001` | The spec does not say who chooses it |
| Duplicate child | Refused when name, birth date and phone all match | Twins differ in name |
| Opted-out records | Hidden from search; only an admin can list or reactivate them | "Hides it from lists" |
| Admin and clinical records | An admin edits child details but sees no vaccination record | The spec leaves ADMIN out of the timeline API |
| Reaction notes | Added in this phase, at `POST /api/doses/:id/adverse-events` | An MVP feature the build phases do not place; the spec lists no API for it |
| Flags for the doctor | Reactions from the last 30 days on the home page; invalid doses on the child's page | A list of all invalid doses fits with the due lists in Phase 4 |
| Consent wording | Version `2026-12-v1`, in `messages/*.json` | **Have it checked**, and the Hindi, before real use |

## Phase 4 decisions

| Topic | Decision | Why |
| --- | --- | --- |
| "Due this week" | Doses open on any day from today to six days ahead, not yet overdue; the dates can be changed | The spec does not define the window |
| Overdue list | Every overdue dose today, whatever dates are chosen | An overdue child must not drop off because of a date filter |
| One line per child | All of a child's doses together | A family gets one call |
| Call list order | Follow-up date reached, then not called, then called, then waiting; longest overdue first | The spec gives no order. **Ask whether recent defaulters should come first** |
| Waiting children | Stay on the list, at the end; left off the printed list | They have promised a date |
| A call is settled | Once a dose is recorded on or after the day of the call | An old promise should not follow the child around |
| "Will come" and "Refused" | Need a date and a reason respectively | The spec says "will come on date" and "refused (with reason)" |
| "Moved away" | Marks the child as moved, off all lists; reversible on the child's page | Calling again is pointless |
| "Refused" | The child stays on the list | A refusal can change; a doctor may want to follow up |
| Who is never listed or called | Moved, deceased and opted-out children | |
| Printed call list | First names, area, phone, vaccines, and a blank outcome column; at most 300 children | Section 8: first name and area only |
| Catch-up | Earliest date per remaining dose from schedule gaps alone; shown when something is overdue | A suggestion only. **It knows nothing of live-vaccine spacing or age-specific catch-up rules** |

**Speed (2026-12-20):** section 10 asks for due lists under 1 second with 5,000
children. **Now met in testing:** with 71,628 doses, production build, both list
tabs took 0.3 to 0.5 seconds (median) and the first load after a dose was added
0.4 to 0.7 seconds. This PC was running other projects, and slower figures of up
to 1.5 seconds appeared when its processor was nearly full or the app had just
started. Measure again on the clinic PC. How:

- The dose query hashes corrections once (about 3 times quicker).
- The app keeps the doses it last read until a dose is added. Safe because the
  database refuses to change or delete a dose.
- It remembers each child's dates until the day, schedule, settings, birth date
  or doses differ.

The cost is memory: the app used up to 670 MB during the test.

## Phase 5 decisions

| Topic | Decision | Why |
| --- | --- | --- |
| Coverage | Per scheduled dose, among active children past the recommended age plus grace days, counting valid doses only | "Coverage of children registered" is not defined further. **Ask whether moved children should count** |
| Dropout | First dose to last dose of each course, among children old enough for the last | Courses come from the schedule's "requires" links, so no vaccine is named in code |
| Defaulters | Active children with at least one overdue dose today | |
| Wastage rate | Wasted out of used plus wasted | Doses still in stock are neither |
| Wasted vaccine | Logged with a reason; cannot be more than the batch has left; no edit | A wrong entry has no correction screen yet. **Ask if one is needed** |
| Session sheet | Doses due on the date, plus children who said they would come then; full names | For use inside the clinic, unlike the call list |
| Card | A5; English or Hindi chosen on the page; valid doses only | Invalid doses stay on the child's record |
| Admin and report data | Admin can use reports, `doses.csv` and a child's download, which contain names and doses | Section 7 gives reports to ADMIN, though Phase 3 hides the record screen from admins. **Confirm** |
| Delete requests | Met by anonymising: name, guardian, phone, area, ABHA, birth weight and call notes removed, birth date moved to the 1st of the month | Records are never deleted. **Check this satisfies your legal adviser** |
| What anonymising leaves | Dose and reaction notes, and old values of a changed birth date in the audit log | Dose rows cannot be updated. Staff should not type names in notes |
| Who may be anonymised | Opted out, or no registration, dose or call for `RETENTION_YEARS` | |
| Backups | A separate small container; daily at 2 am or when the PC is next on; AES-256 with `BACKUP_PASSPHRASE`; 14 days | A clinic PC is often off at night |
| Backup limits | Same disk as the database; no tamper check | **Copy `backups/` to a USB drive or another PC regularly** |

## Phase 6 decisions

| Topic | Decision | Why |
| --- | --- | --- |
| Zero-dose figure | The landing page gives the 2025 estimate (679,000) from UNICEF India, July 2026 | Estimates are revised each July; update it then |
| Demo sign-ins | Four published accounts, one per role; no lockout; password and user changes switched off | One visitor must not shut out the others |
| Demo reset | Nightly, at `GET /api/demo/reset`, guarded by `CRON_SECRET` instead of a role | No one is signed in. With `/api/health`, the only routes without a role check |
| Protecting real data | Demo seed and reset refuse any database that was not empty when first made a demo | `DEMO_MODE` set by mistake must not wipe a register |
| Seed on start | The container runs the seed at each start | The landing page promises three commands |
| Offline | Only scripts, styles, fonts and icons are kept on the device; offline shows a notice | Children's records must not sit in a browser cache. **So the app does not work without the server** |
| Installable | Only over HTTPS or localhost | A browser rule |
| Fonts | Inter and Noto Sans Devanagari downloaded at build time and served by the app | Hindi looks the same on every device; still no internet needed to run |
| Vaccine names | Stay in English on Hindi screens | They are schedule data. **Say if you want Hindi names** |
| Landing page links | GitHub link and demo button appear once `REPO_URL` and `DEMO_URL` are set | No email or contact line in the footer |
| Hindi | Written by the assistant | **Have a fluent reader check all of `messages/hi.json`** |

## Phase 7 decisions

| Topic | Decision | Why |
| --- | --- | --- |
| "Advance the system date" | A test-only file, `tests/e2e/fake-clock.mjs`, shifts the server's clock. The app has no date override | An override in the app could be used to back-date records |
| Call time | Stored from the app's clock, not the database library's default | The same clock decides "today" for the call list |
| Test databases | API and browser tests each use their own `..._test` database and empty it | Never the clinic's data |
| CI | Tests on every push, plus a Docker install from nothing with a backup and restore | Both jobs passed on the first push |
| Lost admin password | A documented database command makes a new admin; no reset screen | A reset screen without sign-in would be a way in |
| Dependency warnings | `npm audit` lists 9, including 2 critical in the test runner (`tinypool`, via Vitest 3). Not upgraded | Vitest and tinypool are not in the app's Docker image; Vitest 5 is a breaking change |
