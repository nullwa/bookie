# Chapter 3: Technology stack

This chapter lists the technologies in use, the role of each, and the basis on which it was chosen. It describes the choices actually made during the project, including those later reversed. The reasoning behind structural choices is in the [design decisions](05-design-decisions.md).

Bookie was rebuilt from December 2026 as a new repository layout. The previous version, on the `develop` branch, was a NestJS server with TypeORM, MySQL, Passport and Scalar, and several choices below carry over from it.

## 3.1 Platform

| Technology | Version | Role | Basis for the choice |
| --- | --- | --- | --- |
| Bun | 1.4.5 | Package manager, runtime and test runner | Replaced npm, and then Node.js and Jest. It runs the TypeScript sources directly, with the decorators NestJS needs |
| TypeScript | 7.0 | Language of the whole repository | Adopted for the native compiler. One version, installed at the root |
| Turborepo | 2.11 | Runs `dev`, `build` and `lint` across the workspaces | Orders the tasks and starts the applications together. Kept when the repository moved to Bun |
| oxlint | 1.98 | Linter, using type information | Came with the NestJS 12 starter. A promise that is not awaited is an error |

Bun installs with the `hoisted` linker, so the repository has a single `node_modules` at its root. This was a requirement from the start; Bun's default for workspaces creates one per package.

## 3.2 API

| Technology | Version | Role | Basis for the choice |
| --- | --- | --- | --- |
| NestJS | 12 | Framework: modules, dependency injection, guards, pipes, filters | Carried over from the previous version |
| Express | 5 | HTTP server under NestJS | The NestJS default. Fastify was suggested and not adopted |
| Zod | 4.6 | Validates requests and the environment | One schema gives the check and the type, and can run in the web application too |
| Passport | 0.7 | Authentication, with `passport-jwt` and `passport-google-oauth20` | Same library and strategies as the previous version |
| `@nestjs/jwt` | 12 | Signs and verifies tokens (HS256) | |
| `Bun.password` | Built in | Hashes passwords with argon2id | Replaced bcrypt: no native module to install |
| `@nestjs/throttler` | 6.8 | Limits requests per IP address | |
| `@nestjs/schedule` | 12 | Runs the [scheduled tasks](10-emails-and-tasks.md#102-scheduled-tasks) inside the API | No separate worker or queue to operate |
| Helmet | 9 | Security headers | |
| Nodemailer | 10 | Sends emails over SMTP | SMTP works with any provider. A sandbox such as Mailtrap is enough for development |

## 3.3 Web application

| Technology | Version | Role | Basis for the choice |
| --- | --- | --- | --- |
| React Router | 8.5 | Framework: routing, and the pages written ahead as HTML | Every component runs in the browser ([D-31](05-design-decisions.md#d-31-react-router-instead-of-nextjs)) |
| Vite | 8.4 | Development server and build | Required by React Router |
| React | 19.3 | User interface | Required by React Router |
| Geist, IBM Plex Sans Arabic | | Fonts of the website, the second for Arabic letters. Served by the website itself | |
| Hedvig Letters Serif, Noto Naskh Arabic | | The elegant style of a business's name, in the example booking page | |
| Tailwind CSS | 4.3 | Styles | Required by `@nullwa/ui` |
| `@nullwa/ui` | 0.2 | React components and theme, copied into `packages/ui` | |

## 3.4 Data

| Technology | Version | Role | Basis for the choice |
| --- | --- | --- | --- |
| PostgreSQL | 19 | Database | Exclusion constraints refuse overlapping bookings in the database itself, which MySQL cannot do |
| TypeORM | 1.1 | Entities, queries, transactions, creation of the tables | Carried over from the previous version, after a first setup with Drizzle |
| `pg` | 8.23 | PostgreSQL driver | Required by TypeORM |

## 3.5 Documentation and tests

| Technology | Version | Role | Basis for the choice |
| --- | --- | --- | --- |
| `@nestjs/swagger` | 12 | Generates the OpenAPI document | Request bodies are generated from the Zod schemas |
| Scalar | 1.2 | Shows that document at `/docs` | Carried over from the previous version |
| `bun:test` | Built in | Test runner | Jest did not run the end-to-end tests under Bun |
| Supertest | 7 | Sends HTTP requests in tests | |
| Faker | 10 | Seed data, and examples in the API documentation | |

An empty basis means that no alternative was discussed.

## 3.6 Choices that were reversed

| Subject | First | Now | Reason |
| --- | --- | --- | --- |
| Package manager | npm workspaces | Bun workspaces | Moved on 14 December 2026 |
| Building the API | NestJS CLI, compiled to `dist` | Bun runs `main.ts` | The CLI needs an interface that TypeScript 7 no longer has. See [D-02](05-design-decisions.md#d-02-the-api-runs-from-source) |
| Tests | Jest | `bun:test` | `ts-jest` needs TypeScript 6 |
| Database | MySQL | PostgreSQL | Overlaps can be refused by a constraint |
| Data access | Drizzle | TypeORM | Changed on 17 December 2026, when `users` was the only table |
| Schema changes | Migrations | Synchronization | Simpler while there is no production database. See [D-05](05-design-decisions.md#d-05-tables-synchronized-from-the-entities) |
| Request validation | class-validator | Zod | Its classes need decorators, so the web application could not share them |
| Tokens | httpOnly cookies | `Authorization: Bearer` | See [D-09](05-design-decisions.md#d-09-passport-with-bearer-tokens) |
| Google sign-in | `google-auth-library` | `passport-google-oauth20` | Both kinds of sign-in go through Passport |

## 3.7 Considered and not used

| Subject | Reason |
| --- | --- |
| Docker | Too much memory for the development machine. PostgreSQL is installed natively |
| oRPC, contract-first | It would replace the answer format and the error handling already built |
| API versioning | Only Bookie's own web application calls the API |
| NestJS Observe | Hosted monitoring proposed by the NestJS starter; not needed |

## 3.8 Planned

| Technology | Role | State |
| --- | --- | --- |
| ClicToPay | Payments in Tunisia | Decided, or another Tunisian provider |
| Stripe | International payments | Decided |
| SMS provider | Messages to customers | To be chosen; it must offer a free sandbox for tests |

## 3.9 Patched dependency

`passport-oauth2` 1.8.0 generates its PKCE verifier with a deprecated function, `crypto.pseudoRandomBytes`. The file in `patches/` replaces it with `crypto.randomBytes`, and Bun applies it at installation. The patch can be removed once a corrected version is published.

---

[← Chapter 2](02-requirements.md) · [Contents](../README.md) · [Chapter 4 →](04-architecture.md)
