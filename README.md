# VaxTrack

Free, open-source child immunisation register and due list for clinics and small
hospitals. **Under construction: Phase 5 of 7.** Full specification in
[Spec.md](Spec.md).

> Verify the vaccine schedule against the current official one before clinical
> use. See [DECISIONS.md](DECISIONS.md).

## Run

Needs Docker Desktop.

```sh
cp .env.example .env   # set POSTGRES_PASSWORD (in both places), AUTH_SECRET,
                       # ADMIN_PHONE, ADMIN_PASSWORD and BACKUP_PASSPHRASE
docker compose up -d --build
docker compose exec app npx prisma db seed
```

Open <http://localhost:3011> and sign in with the admin phone and password. Then
change the password under your name, and add staff under **Users**.

To add 80 invented children for trying it out:

```sh
docker compose exec -e SEED_DEMO_DATA=true app npx prisma db seed
```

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
```

## Licence

[MIT](LICENSE)
