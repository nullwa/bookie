# Annex C: Architecture

## Stack

| Concern | Choice |
| --- | --- |
| Runtime, package manager, test runner | Bun 1.4 |
| Tasks across packages | Turborepo 2 |
| Language | TypeScript 7 |
| API | NestJS 12, on Express |
| Database | PostgreSQL, through TypeORM 1.1 |
| Validation | Zod 4 |
| Sign-in | Passport (JWT and Google), argon2id passwords |
| Email | Nodemailer |
| API docs | OpenAPI, shown with Scalar |

## Repository

```
bookie/
├── apps/
│   └── api/
│       ├── main.ts           # starts the server
│       ├── app.module.ts     # puts the modules together
│       ├── common/           # guards, decorators, pipes, filters, interceptors
│       ├── config/           # environment, database, uploads, API docs
│       ├── database/         # base entity, seeds, db:seed and db:admin
│       ├── modules/          # one folder per feature
│       └── test/
├── packages/
│   ├── kit/                  # @bookie/kit
│   ├── config-ts/            # @bookie/config-ts: tsconfig presets
│   └── docs/                 # this report and its annexes
└── patches/                  # a fix for passport-oauth2, applied by Bun
```

**`@bookie/kit`** is what the API and the future web app share: types, Zod schemas, constants (error codes, roles, limits), email templates and date helpers. A form in the web app can check its fields with the schema the API uses. It has no build step: it is imported as TypeScript.

## Modules of the API

Each module has one controller and one service, for one kind of thing:

| Module | Responsibility |
| --- | --- |
| `auth` | Registration, sign-in, tokens, sessions, passwords, Google |
| `users` | Accounts, profiles, plans; stores sessions and tokens for `auth` |
| `businesses` | Businesses, their public pages, photos and customers |
| `staff` | The accounts of the people who work for a business |
| `services` | What a business offers |
| `resources` | Tables, rooms and other things that get booked, and their types |
| `availability` | Opening hours, blocked times, and the free times worked out from them |
| `bookings` | Bookings, from the request to the visit |
| `pictures` | Stores, serves and cleans up uploaded pictures |
| `mail` | Sends emails |
| `dev` | `POST /dev/seed`; not loaded in production |

Routes sit under the thing they act on, not under its parent: `/staff/:id`, with the business given as `businessId`, rather than `/businesses/:id/staff/:id`.

## What happens to a request

```mermaid
flowchart TD
    A[Request] --> B[Security headers, CORS]
    B --> C{Rate limit}
    C -- exceeded --> X[Error answer]
    C --> D{Signed in?}
    D -- no, and not public --> X
    D --> E{Role and abilities}
    E -- missing --> X
    E --> F{Body, query and params match the schema?}
    F -- no --> X
    F --> G[Controller, then service]
    G -- throws --> X
    G --> H[Success answer]
```

A route is private unless it says otherwise. Four decorators change that:

| Decorator | Effect |
| --- | --- |
| `@Public()` | No sign-in needed |
| `@OptionalAuth()` | Visitors are accepted, and a token is checked if there is one |
| `@Roles(...)` | One of these roles is needed |
| `@Abilities(...)` | All of these abilities are needed |

Services check what depends on the data, such as whether the business belongs to the user. Something that belongs to another business answers `NOT_FOUND`, exactly like something that doesn't exist, so ids give nothing away.

### Answers

Every JSON answer has one of two shapes:

```json
{ "success": true, "data": { "id": 12, "status": "pending" } }
```

```json
{
  "success": false,
  "error": {
    "status": 400,
    "code": "VALIDATION_FAILED",
    "message": "Some fields are invalid.",
    "issues": [{ "path": "email", "message": "Invalid email address" }]
  }
}
```

Rely on `code`, which is stable; `message` is written for people. `issues` only comes with `VALIDATION_FAILED`. Unknown fields are refused, not ignored. The codes are in the [API reference](annex-i-api-reference.md#error-codes).

Errors from PostgreSQL are translated too. A unique email becomes `EMAIL_ALREADY_USED`, an overlapping booking `SLOT_TAKEN`. An unexpected error is logged and answered as `INTERNAL_ERROR`, without details.

### Rate limits

Each IP address may send 100 requests a minute to a route, and 5 to a sensitive one, such as sign-in, registration and passwords. Counters are kept in memory: they restart with the API, and each instance has its own.

## Decisions worth knowing

- **The database has the last word on double bookings.** The service looks for a free time first, but an exclusion constraint is what guarantees that two bookings never overlap. See [Bookings](annex-g-bookings.md#no-double-bookings).
- **Free times are computed, never stored.** They come from the opening hours, the blocked times and the bookings, so there is nothing to keep in sync.
- **The status of a booking is computed.** It follows from a few dates, so a booking is `completed` the moment it ends, without a task to update it.
- **The account is read on every request.** Tokens could be trusted until they expire, but then a sign-out or a deactivation would take up to 15 minutes to apply. One query makes it immediate.
- **Nothing with a history disappears.** A service, a person or a business that has bookings is hidden rather than deleted, so past bookings can still name it.
- **Times are stored as instants.** Each business has a time zone, and its opening hours are times of day there, so they stay right when the clocks change.

---

[← Annex B](annex-b-configuration.md) · [Contents](../README.md) · [Annex D →](annex-d-data-model.md)
