# VaxTrack

Free, open-source child immunisation register and due list for clinics and small
hospitals, in English and Hindi. It registers children, works out which vaccine
is due when, lists who to call, tracks vaccine stock, prints the vaccination
card and reports coverage and dropout. It does not connect to U-WIN.

**[Try the live demo](https://vaxtrack-eight.vercel.app)** (invented children only; never enter real details).

- **Setting up a clinic?** Follow the [admin guide](ADMIN_GUIDE.md).
- Full specification: [Spec.md](Spec.md). Choices made: [DECISIONS.md](DECISIONS.md).
- **Not yet used in a clinic.** A doctor must check the schedule first.

> Verify the vaccine schedule against the current official one before clinical
> use. See [DECISIONS.md](DECISIONS.md).

## Run

Needs Docker Desktop.

```sh
cp .env.example .env   # set POSTGRES_PASSWORD (in both places), AUTH_SECRET,
                       # ADMIN_PHONE, ADMIN_PASSWORD and BACKUP_PASSPHRASE
docker compose up -d --build
```

Open <http://localhost:3011>, choose **Sign in**, and sign in with the admin phone and password. Then
change the password under your name, and add staff under **Users**.

To add 80 invented children for trying it out:

```sh
docker compose exec -e SEED_DEMO_DATA=true app npx prisma db seed
```

The first start creates the clinic, the schedule and the admin from `.env`. If
sign-in fails, look for `SEED FAILED` in `docker compose logs app`.

## Install on a phone or PC

The app can be installed from the browser menu. Browsers allow this only over
HTTPS or on `localhost`, so on a plain `http://` clinic network address it works
in the browser but cannot be installed. No records are stored on the device.

## Public demo

For a copy with invented data only, never for a clinic. It needs an **empty**
database.

1. Set `DATABASE_URL`, `AUTH_SECRET`, `DEMO_MODE=true` and a random
   `CRON_SECRET` on the host (for example Vercel with a Neon database).
2. Once, from your computer, against that database:
   `npx prisma migrate deploy` then `DEMO_MODE=true npx prisma db seed`.
3. Deploy. [vercel.json](vercel.json) resets the data every night at 2 am India
   time.

The demo publishes its own sign-ins and blocks password and user changes. The
reset refuses to touch a database that was not set up as a demo.

## Who can do what

| Screen | Admin | Doctor | Nurse | Front desk |
| --- | --- | --- | --- | --- |
| Home, own password | yes | yes | yes | yes |
| Register, search and edit children | yes | yes | yes | yes |
| Vaccination record (view) | | yes | yes | yes |
| Record a dose, note a reaction | | yes | yes | |
| Correct a dose | | yes | | |
| Due and overdue lists, printed call list | | yes | yes | yes |
| Record a call | | | yes | yes |
| Vaccine stock and wastage | yes | | yes | |
| Session sheet, vaccination card | | yes | yes | yes |
| Reports and CSV | yes | yes | | |
| Download one child's data | yes | yes | | |
| Audit log, anonymising records | yes | | | |
| Schedule (view) | yes | yes | | |
| Schedule (change), vaccines, users, clinic | yes | | | |

## Backups

The `backup` service writes one encrypted copy of the database into `backups/`
every day and keeps 14 days of them. It makes none while `BACKUP_PASSPHRASE` is
empty. Keep the passphrase somewhere other than this computer, and copy the
`backups/` folder to another drive regularly.

```sh
docker compose logs backup                 # did it run?
docker compose exec backup backup.sh now   # take one now
```

To restore, load a file into a new database and check it:

```sh
docker compose exec backup restore.sh /backups/<file>.dump.enc vaxtrack_restored
```

To make it the live database (the old one is kept as `vaxtrack_old`):

```sh
docker compose stop app backup
docker compose exec db psql -U vaxtrack -d postgres \
  -c "ALTER DATABASE vaxtrack RENAME TO vaxtrack_old" \
  -c "ALTER DATABASE vaxtrack_restored RENAME TO vaxtrack"
docker compose up -d
```

## Develop

Needs Node 20 or newer.

```sh
npm install
docker compose up -d db
npm run db:migrate
npm run db:seed
npm run dev                   # http://localhost:3011
npm test                      # unit tests
npm run test:api              # needs the database; uses vaxtrack_test
npm run typecheck
npm run test:e2e              # browser test, see below
```

The browser test registers a newborn, records the birth doses, moves the app's
date 50 days on, records the call and the doses, and prints the card. It builds
the app, runs it on port 3099 and empties its own database,
`vaxtrack_e2e_test`. Before the first run, `npx playwright install chromium`;
or use a browser already installed with `PW_CHANNEL=msedge` (or `chrome`). It
overwrites `.next`, so stop `npm run dev` first.

[CI](.github/workflows/ci.yml) runs all of these on every push, and also installs
with Docker from nothing, takes a backup and restores it.

## Licence

[MIT](LICENSE)
