# Bookie

Bookie is a booking platform for service businesses: salons, barbers, spas, studios, restaurants. Businesses manage their staff, services, opening hours and bookings; their customers see which times are really free, and book one.

This repository has the API and the package it will share with the web app, which isn't built yet.

## Quick start

You need [Bun](https://bun.sh) 1.4.5 or later, and PostgreSQL.

```sh
bun install
createdb bookie
cp .env.example .env    # then set DATABASE_URL and the two AUTH_JWT_* secrets
bun run db:seed         # creates the tables and fake data
bun run dev:api
```

Open <http://localhost:4000/docs> to browse and try the API. Sign in as `owner@bookie.test` with the password `password123`.

[Getting started](packages/docs/annexes/annex-a-getting-started.md) has the details, the other accounts, and how to run the tests.

## Repository

| Folder               | Contents                                                                               |
| -------------------- | -------------------------------------------------------------------------------------- |
| `apps/api`           | The API: NestJS 12 on Bun, PostgreSQL through TypeORM                                  |
| `packages/kit`       | `@bookie/kit`: types, Zod schemas, constants and email templates to share between apps |
| `packages/config-ts` | `@bookie/config-ts`: tsconfig presets                                                  |
| `packages/docs`      | The report and its annexes                                                             |

## Scripts

| Script                                              | What it does                                     |
| --------------------------------------------------- | ------------------------------------------------ |
| `bun run dev`                                       | Starts every app in watch mode                   |
| `bun run dev:api`                                   | Starts only the API                              |
| `bun run build`                                     | Type-checks everything                           |
| `bun run lint`                                      | Lints everything                                 |
| `bun run db:seed`                                   | Updates the tables and fills them with fake data |
| `bun run db:admin <email> <first name> <last name>` | Creates an admin                                 |

Run the tests from `apps/api`, with `bun run test`.

## Documentation

[`packages/docs`](packages/docs/README.md) is the project's end-of-studies report: context, requirements, design, sprints and results. Its annexes are the technical reference:

- [Getting started](packages/docs/annexes/annex-a-getting-started.md)
- [Configuration](packages/docs/annexes/annex-b-configuration.md)
- [Architecture](packages/docs/annexes/annex-c-architecture.md)
- [Data model](packages/docs/annexes/annex-d-data-model.md)
- [Accounts and access](packages/docs/annexes/annex-e-accounts-and-access.md)
- [Businesses](packages/docs/annexes/annex-f-businesses.md)
- [Bookings](packages/docs/annexes/annex-g-bookings.md)
- [Emails and scheduled tasks](packages/docs/annexes/annex-h-emails-and-tasks.md)
- [API reference](packages/docs/annexes/annex-i-api-reference.md)

When the code changes, update the annex that describes it.
