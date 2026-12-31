# Bookie

Bookie is a booking platform for service businesses: salons, barbers, spas, studios, restaurants. Businesses manage their staff, services, opening hours and bookings; their customers see which times are really free, and book one.

This repository has the API, the public website, and the packages they share. The website has its home page, in French, Arabic and English. The dashboard for customers and businesses isn't built yet.

## Quick start

You need [Bun](https://bun.sh) 1.4.5 or later, and PostgreSQL.

```sh
bun install
createdb bookie
cp .env.example .env    # then set DATABASE_URL and the two AUTH_JWT_* secrets
bun run db:seed         # creates the tables and fake data
bun run dev
```

The website is at <http://localhost:3000>. Open <http://localhost:4000/docs> to browse and try the API. Sign in as `owner@bookie.test` with the password `password123`.

[Getting started](packages/docs/annexes/a-getting-started.md) has the details, the other accounts, and how to run the tests.

## Repository

| Folder               | Contents                                                                               |
| -------------------- | -------------------------------------------------------------------------------------- |
| `apps/api`           | The API: NestJS 12 on Bun, PostgreSQL through TypeORM                                  |
| `apps/www`           | The public website: React, React Router and Tailwind CSS                              |
| `packages/kit`       | `@bookie/kit`: types, Zod schemas, constants and email templates to share between apps |
| `packages/ui`        | `@bookie/ui`: the React components and theme of the website, copied from `@nullwa/ui`  |
| `packages/config-ts` | `@bookie/config-ts`: tsconfig presets                                                  |
| `packages/docs`      | The documentation                                                                      |

## Scripts

| Script                                              | What it does                                     |
| --------------------------------------------------- | ------------------------------------------------ |
| `bun run dev`                                       | Starts every app in watch mode                   |
| `bun run dev:api`                                   | Starts only the API                              |
| `bun run dev:www`                                   | Starts only the website                          |
| `bun run build`                                     | Type-checks everything and builds the website    |
| `bun run lint`                                      | Lints everything                                 |
| `bun run db:seed`                                   | Updates the tables and fills them with fake data |
| `bun run db:admin <email> <first name> <last name>` | Creates an admin                                 |

Run the tests from `apps/api`, with `bun run test`.

## Documentation

The documentation is in [`packages/docs`](packages/docs/README.md): requirements, technology stack, architecture, design decisions, data model and the rules of each part of the product. The pages most useful to work on the code:

- [Getting started](packages/docs/annexes/a-getting-started.md)
- [Configuration](packages/docs/annexes/b-configuration.md)
- [Architecture](packages/docs/chapters/04-architecture.md)
- [Design decisions](packages/docs/chapters/05-design-decisions.md)
- [API reference](packages/docs/annexes/c-api-reference.md)

When the code changes, update the chapter that describes it.
