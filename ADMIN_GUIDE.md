# VaxTrack: guide for the clinic administrator

This guide is for the person at the clinic who sets VaxTrack up and looks after
it. You need to be able to type commands into a terminal (on Windows,
PowerShell). You do not need to be a programmer.

> **Before the first real child is registered,** a doctor must check the vaccine
> schedule against the current official Universal Immunisation Programme
> schedule (step 4 below). VaxTrack works out dates from it. It does not replace
> a doctor's judgement, and it does not send anything to U-WIN.

## 1. What you need

- One computer that stays on during clinic hours, with 2 GB of free memory:
  Windows with [Docker Desktop](https://www.docker.com/products/docker-desktop/),
  or Ubuntu with Docker Engine and the Compose plugin.
- [Git](https://git-scm.com/downloads), to download VaxTrack and its updates.
- A second place for backup copies, such as a USB drive.
- Internet for installing and updating. Daily use needs only the clinic network.

## 2. Install

Download VaxTrack (the address is on the project page) and open its folder:

```sh
git clone <project address> vaxtrack
cd vaxtrack
```

Copy `.env.example` to a new file named `.env`:

```sh
cp .env.example .env
```

Open `.env` in a text editor and fill in these lines:

| Line | What to put |
| --- | --- |
| `POSTGRES_PASSWORD` | A long password of letters and digits only. |
| `DATABASE_URL` | Replace `change-me` with the same password. |
| `AUTH_SECRET` | 32 or more random letters and digits. |
| `ADMIN_NAME`, `ADMIN_PHONE` | Your name and 10-digit phone number. |
| `ADMIN_PASSWORD` | A password of at least 10 characters. |
| `BACKUP_PASSPHRASE` | Another long password. **Write it down and keep it away from this computer.** Without it no backup can be read. |

Leave `DEMO_MODE` as `false`. Then start it:

```sh
docker compose up -d --build
```

The first start takes several minutes. When it finishes, open
<http://localhost:3011> on that computer.

**Other computers and phones** on the clinic network open
`http://<this computer's IP address>:3011`. Ask whoever looks after your network
to give the computer a fixed IP address. If the page does not open from another
device, allow port 3011 in the computer's firewall.

**Keep it on the clinic network only.** Over plain `http://`, passwords and
records travel unencrypted. Do not open port 3011 to the internet.

**After a restart** VaxTrack starts again by itself once Docker is running. On
Windows, turn on *Start Docker Desktop when you sign in* in Docker Desktop's
settings.

## 3. First sign-in

1. Choose **Sign in** and use your phone number and password.
2. Select your name at the top, and change your password.
3. Open `.env` and empty the `ADMIN_PASSWORD` line.
4. Open **Clinic** and enter the clinic's name, address and phone. These are
   printed on vaccination cards.

The same screen has these settings:

| Setting | Starts at | Meaning |
| --- | --- | --- |
| Days after the due date before a dose is overdue | 7 | When a child moves to the overdue list. |
| Warn when doses left are at or below | 10 | Low-stock warning. |
| Warn this many days before expiry | 30 | Expiry warning. |
| Track vaccine stock | on | When on, each dose given at the clinic needs a batch. |
| Days to wait before repeating an invalid dose with no set gap | 28 | Used for repeat doses. |

The button at the top switches between English and Hindi.

## 4. Check the vaccine schedule

The schedule that comes with VaxTrack is a **draft**. Sit with a doctor and:

1. Open **Schedule**. Ages and gaps are in days.
2. Compare every row with the current official schedule. The minimum gaps in
   particular were assumed and need checking.
3. To change it, choose **Download as CSV**, edit the file in a spreadsheet
   without changing the column headings, save it as CSV, and upload it under
   **Change the schedule**.
4. Read **What will change** carefully, then choose **Apply these changes**.

A dose missing from your file is switched off, not deleted. Japanese
encephalitis doses are switched off to begin with; switch them on if your
district is one where the vaccine is given. Check the schedule again whenever
the government announces a change.

## 5. Add staff

Open **Users** and add one account for each person. Do not share accounts: each
dose and change is recorded under the name of the person signed in.

| Role | Can do |
| --- | --- |
| Admin | Clinic settings, users, vaccines, schedule, stock, reports, audit log, privacy. Cannot see a child's vaccination record on screen. |
| Doctor | Records and **corrects** doses, sees lists, reports and records. |
| Nurse | Records doses and reactions, records calls, manages stock. |
| Front desk | Registers children, records calls, prints lists and cards. |

When someone leaves, edit their account and make it **Inactive**.

Make a **second admin** account for a person you trust. After five wrong
passwords an account is locked for 15 minutes, then works again.

## 6. Add vaccine stock

Open **Stock** and choose **Add batch** for each batch in the fridge: vaccine,
batch number, expiry date and number of doses. Record thrown-away doses under
**Record wasted vaccine**.

A batch or wastage entry cannot be edited afterwards, so check the numbers
before saving.

## 7. Daily routine

| Who | What |
| --- | --- |
| Front desk | Register new children, with the parent's or guardian's consent. |
| Front desk or nurse | Open **Due list**, call the overdue families, choose **Record a call** for each. |
| Front desk or nurse | Before a vaccination day, print the **Session sheet**. |
| Nurse or doctor | Record each dose on the child's page as it is given. |
| Front desk | Print the **Vaccination card** for the family. |
| Nurse | Look at the stock warnings on **Home**. |

- **Children already on paper registers** are registered one by one. For doses
  given earlier, tick **Given elsewhere or earlier** and copy the date from the
  family's card. There is no bulk import of children.
- **A wrong entry** is corrected by a doctor with **Correct**, giving a reason.
  The old entry is kept in the history; nothing is deleted.
- **Printed lists** hold children's names and phone numbers. Keep them safe and
  destroy them after use.
- **Family moved or does not want to be contacted?** Change the record status on
  the child's page to *Moved away* or *Opted out*.

## 8. Backups

VaxTrack writes one encrypted backup into the `backups` folder each day at about
2 am, or when the computer is next on. It keeps 14 days.

**Once a week:**

1. Check that there is a recent file in `backups`.
2. Copy the folder to your USB drive and keep the drive somewhere else.

```sh
docker compose logs backup                 # did it run?
docker compose exec backup backup.sh now   # make one now
```

If the log says `NO BACKUPS ARE BEING MADE`, set `BACKUP_PASSPHRASE` in `.env`
and run `docker compose up -d`.

### Restore a backup

First load it beside the live data, which changes nothing:

```sh
docker compose exec backup restore.sh /backups/<file name> vaxtrack_restored
```

If it ends with `Restored into database vaxtrack_restored`, make it the live
one. The data you had is kept under the name `vaxtrack_old`:

```sh
docker compose stop app backup
docker compose exec db psql -U vaxtrack -d postgres -c "ALTER DATABASE vaxtrack RENAME TO vaxtrack_old" -c "ALTER DATABASE vaxtrack_restored RENAME TO vaxtrack"
docker compose up -d
```

Anything entered after that backup was made is not in it. To restore a second
time, first choose another name instead of `vaxtrack_old`.

**Try a restore once, before you need it.**

**Moving to a new computer:** install as in step 2 with the same `.env`, copy
the backup file into the new `backups` folder, and restore it as above.

## 9. Updating

Take a backup first, then update:

```sh
docker compose exec backup backup.sh now
git pull
docker compose up -d --build
```

Your data stays. An update does not replace your schedule.

## 10. Privacy

Children's records are personal data, and you are responsible for them.

- Register a child only with the parent's or guardian's consent.
- To give a family their child's data, open the child's page and choose
  **Download this record**.
- **Privacy** lists opted-out records and records with no visit or call for
  10 years (`RETENTION_YEARS` in `.env`). Anonymising removes names and contact
  details, keeps the vaccination history, and **cannot be undone**.
- **Audit log** shows who did what.
- Ask a legal adviser how long your clinic must keep records before you
  anonymise any.
- Lock the computer when away, and limit who can open its folders: `.env` holds
  your passwords.

## 11. When something goes wrong

| Problem | What to do |
| --- | --- |
| The page does not open | Check Docker is running, then `docker compose ps`. All three services should be running. |
| Still not opening | `docker compose logs app --tail 50` shows the reason. |
| Sign-in fails right after installing | Look for `SEED FAILED` in `docker compose logs app`. Check `ADMIN_PHONE` (10 digits) and `ADMIN_PASSWORD` (10 or more characters), then run `docker compose up -d --force-recreate app`. |
| A staff member forgot their password | **Users**, edit the account, type a new password. |
| "No usable batch" when recording a dose | Add the batch under **Stock**. |
| A dose shows "Invalid dose, repeat needed" | It was given too early or too soon after the last one. A doctor decides what to do. |

### The only admin forgot their password

This switches off the old admin accounts and creates a new one. In `.env`, set
`ADMIN_PHONE` to a number **not used by any account** and set a new
`ADMIN_PASSWORD`. Then:

```sh
docker compose exec db psql -U vaxtrack -c "UPDATE \"user\" SET role = 'DOCTOR', active = false WHERE role = 'ADMIN'"
docker compose up -d --force-recreate app
```

Sign in with the new phone number, then empty the `ADMIN_PASSWORD` line again.
