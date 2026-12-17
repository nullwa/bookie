# Bookie

Bookie is a multi-tenant booking platform for service businesses: salons, barbers, clinics, coaches, consultants and anyone else who works by appointment. Business owners manage their services, availability, bookings, clients and revenue; their clients browse services and book online.

The requirements, design and technical decisions are documented in [`packages/docs`](packages/docs/README.md).

## Stack

| Concern | Choice |
|---|---|
| Runtime and package manager | [Bun](https://bun.sh) 1.4.5, with workspaces |
| Monorepo tasks | [Turborepo](https://turborepo.dev) |
| API | [NestJS](https://nestjs.com) 12 (Express) |
| Database | PostgreSQL with [Drizzle ORM](https://orm.drizzle.team) |
| Validation | [Zod](https://zod.dev) 4 |
| Language | TypeScript 7 |

## Repository layout

```
bookie/
├── apps/
│   └── api/              # NestJS API
├── packages/
│   ├── kit/              # @bookie/kit: types, constants and schemas shared by the API and the web app
│   ├── config-ts/        # @bookie/config-ts: shared tsconfig presets
│   └── docs/             # documentation and knowledge base (not a package)
├── .env                  # environment variables for every app (not committed)
└── turbo.json
```

## Getting started

### Prerequisites

- Bun 1.4.5 or later
- PostgreSQL, with a database for Bookie (e.g. `createdb bookie`)

### Setup

1. Install the dependencies:

   ```sh
   bun install
   ```

2. Create a `.env` file at the repository root:

   ```env
   # development | staging | production (the scripts set it; this is the default for tests and tools)
   APP_ENV=development
   API_PORT=4000
   # Origin of the web app, allowed by CORS
   API_CORS=http://localhost:3000
   DATABASE_URL=postgres://user:password@localhost:5432/bookie
   ```

   The API validates these at startup and lists any that are missing or invalid.

3. Apply the database migrations:

   ```sh
   (cd apps/api && bun run db:migrate)
   ```

4. Start the API, from the repository root:

   ```sh
   bun run dev:api
   ```

## Scripts

From the repository root:

| Script | What it does |
|---|---|
| `bun run dev` | Starts every app in watch mode |
| `bun run dev:api` | Starts only the API in watch mode |
| `bun run build` | Type-checks every app and package |

From `apps/api`:

| Script | What it does |
|---|---|
| `bun run test` / `bun run test:e2e` | Runs the tests / the end-to-end tests (they need the database) |
| `bun run db:generate` | Generates a migration from changes to the Drizzle schema |
| `bun run db:migrate` | Applies pending migrations |
| `bun run db:studio` | Opens Drizzle Studio to browse the database |
