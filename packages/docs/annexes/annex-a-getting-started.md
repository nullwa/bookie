# Annex A: Getting started

## Tools

| Tool | Version | Use |
| --- | --- | --- |
| Bun | 1.4.5 | Runtime, package manager, tests |
| TypeScript | 7 | Language |
| NestJS | 12 | API framework |
| PostgreSQL | 19 | Database |
| TypeORM | 1.1 | Data access |
| Zod | 4 | Validation |
| Turborepo | 2 | Tasks of the repository |
| oxlint | 1 | Linter |
| Visual Studio Code | | Editor |
| Git and GitHub | | Versions |

## Requirements

- [Bun](https://bun.sh) 1.4.5 or later
- PostgreSQL, running locally, with a user that may create databases and extensions. Bookie is developed on version 19.

There is no Docker setup, and nothing to build: Bun runs the TypeScript files directly.

## Install and run

1. Install the dependencies from the repository root:

   ```sh
   bun install
   ```

2. Create a database:

   ```sh
   createdb bookie
   ```

3. Copy the environment template, at the root too. The copy is git-ignored:

   ```sh
   cp .env.example .env
   ```

   Then set these three in `.env`. [Configuration](annex-b-configuration.md) covers the rest, which can wait:

   | Variable | Value |
   | --- | --- |
   | `DATABASE_URL` | `postgres://<user>:<password>@localhost:5432/bookie` |
   | `AUTH_JWT_SECRET` | At least 32 random characters, e.g. from `openssl rand -base64 48` |
   | `AUTH_JWT_REFRESH_SECRET` | Another random value, different from the first |

4. Create the tables and fill them with fake data:

   ```sh
   bun run db:seed
   ```

5. Start the API:

   ```sh
   bun run dev:api
   ```

6. Open <http://localhost:4000/docs>. The sign-in example there is already filled in with a seeded account.

If a variable is missing or invalid, the API stops at startup and lists every problem at once.

## Seeded accounts

All of them have the password `password123`.

| Address | Role |
| --- | --- |
| `admin@bookie.test` | Admin |
| `owner@bookie.test` | Owner of one business |
| `enterprise@bookie.test` | Owner of several businesses, on the enterprise plan |
| `manager@bookie.test` | Manager |
| `staff@bookie.test` | Staff |
| `client@bookie.test` | Client |

The seed creates 39 accounts and 5 businesses, with their staff, services, resources, opening hours, blocked times and bookings. The businesses cover three currencies, three time zones, services performed by someone, tables booked by guests, and massages that need both a person and a room.

Run it again for fresh data, from the terminal or with `POST /dev/seed` in the docs page. It replaces what it created and keeps every other account. It refuses to run in production.

## Create an admin

Nobody can register as an admin. Create one from the terminal, in any environment, once the tables exist:

```sh
bun run db:admin <email> <first name> <last name>
```

It asks for the password twice, or reads it from a pipe. It never promotes an existing account.

## Scripts

From the repository root:

| Script | What it does |
| --- | --- |
| `bun run dev` | Starts every app in watch mode |
| `bun run dev:api` | Starts only the API in watch mode |
| `bun run build` | Type-checks every app and package; there is no output |
| `bun run lint` | Lints with oxlint, using the types |
| `bun run db:seed` | Updates the tables and fills them with fake data |
| `bun run db:admin` | Creates an admin, see [above](#create-an-admin) |

From `apps/api`:

| Script | What it does |
| --- | --- |
| `bun run dev`, `stage`, `start` | Starts the API as `development`, `staging` or `production` |
| `bun run test` | Runs every test |
| `bun run test:watch` | Runs the tests again on each change |
| `bun run test:cov` | Runs the tests with their coverage |
| `bun run test:e2e` | Runs only the end-to-end tests |

## Tests

The tests are in `apps/api/test`. Most are end-to-end: they start the application, send HTTP requests and read a real PostgreSQL database.

They never touch your development data:

- They use their own database, `<your database>_test`. It is created if needed, and its tables are rebuilt on every run.
- They never send an email, whatever `MAIL_HOST` says.
- Pictures go to a temporary folder, deleted at the end.
- Google is faked.

To run one file, from `apps/api`:

```sh
bun run test ./test/bookings.e2e.spec.ts
```

Two runs at the same time need two databases, since each run rebuilds the tables. Give each its own `DATABASE_URL`.

## Debugging

In Visual Studio Code, run the `bun run dev` launch configuration. It starts the API directly, because breakpoints don't work through Turborepo.

## Database schema

There are no migrations. With `DATABASE_SYNC=true`, TypeORM changes the tables to match the entities (`apps/api/modules/**/*.entity.ts`) each time the API starts.

> Renaming or removing a property of an entity drops its column, and the data in it.

If a new required column keeps the API from starting because rows already exist, run `bun run db:seed`: it deletes the seeded rows before updating the tables.

The API refuses to start with `DATABASE_SYNC=true` in production. Migrations are needed before a first deployment.

---

[← Bibliography](../bibliography.md) · [Contents](../README.md) · [Annex B →](annex-b-configuration.md)
