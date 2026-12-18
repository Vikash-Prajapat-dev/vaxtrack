# VaxTrack

Free, open-source child immunisation register and due list for clinics and small
hospitals. **Under construction: Phase 1 of 7.** Full specification in
[Spec.md](Spec.md).

> Verify the vaccine schedule against the current official one before clinical
> use. See [DECISIONS.md](DECISIONS.md).

## Run

Needs Docker Desktop.

```sh
cp .env.example .env          # then change POSTGRES_PASSWORD in both places
docker compose up -d --build
docker compose exec app npx prisma db seed
```

Open <http://localhost:3011>. To add 80 invented children for trying it out:

```sh
docker compose exec -e SEED_DEMO_DATA=true app npx prisma db seed
```

## Develop

Needs Node 20 or newer.

```sh
npm install
docker compose up -d db
npm run db:migrate
npm run db:seed
npm run dev                   # http://localhost:3011
npm test
npm run typecheck
```

## Licence

[MIT](LICENSE)
