# Chapter 4: Architecture

Bookie is one API over one PostgreSQL database. This chapter describes how it is organized, what happens to a request, and the conventions the code follows. The reasons are in the [design decisions](05-design-decisions.md).

## 4.1 System context

```mermaid
flowchart LR
    web[React website<br/>home page only]
    subgraph Server
        api[NestJS API on Bun]
        files[(Pictures)]
        db[(PostgreSQL)]
    end
    google[Google OAuth]
    smtp[SMTP server]

    web -. HTTPS .-> api
    api -- SQL --> db
    api --> files
    api -- identity --> google
    api -- emails --> smtp
```

*Figure 4.1. System context.*

The API holds every rule. The dashboard will present them, and check forms with the same schemas, but the API never relies on that check. Scheduled tasks run inside the API process: there is no worker, queue or cache.

## 4.2 Repository

```
bookie/
├── apps/
│   ├── api/
│   │   ├── main.ts           # starts the server
│   │   ├── app.module.ts     # puts the modules together
│   │   ├── common/           # guards, decorators, pipes, filters, interceptors
│   │   ├── config/           # environment, database, uploads, API docs
│   │   ├── database/         # base entity, seeds, db:seed and db:admin
│   │   ├── modules/          # one folder per feature
│   │   └── test/
│   └── www/                  # the public website
│       ├── next.config.ts    # settings of Next.js, and the redirect from / to /fr
│       ├── app/              # the addresses: one page per language, and the missing pages
│       ├── components/       # the sections/ of the home page, and the shared/ pieces
│       ├── constants/        # links, the logo of each environment, the sizes of the drawn screens, and the fixed lists of the two demos
│       ├── i18n/             # the languages, and every text in languages/
│       ├── providers/        # React providers, and in store/ the state they share
│       ├── styles/           # main.css: the theme and the styles of the page
│       ├── types/            # types every file can use without importing them
│       └── public/images/    # photos, skies, and the drawn screens in screens/
├── packages/
│   ├── kit/                  # @bookie/kit
│   ├── ui/                   # @bookie/ui: components and theme
│   ├── config-ts/            # @bookie/config-ts: tsconfig presets
│   └── docs/                 # this documentation
└── patches/                  # a fix for passport-oauth2, applied by Bun
```

## 4.3 The shared packages

**`@bookie/kit`** is what the API and the web applications share: types, Zod schemas, constants (error codes, roles, limits), email templates and date helpers. A form in the web app can check its fields with the schema the API uses. It has no build step: it is imported as TypeScript.

**`@bookie/ui`** holds the React components and the theme of the website, copied from [`@nullwa/ui`](https://www.npmjs.com/package/@nullwa/ui) by its command. It has no build step either.

- Each component has its own path: `import { Button } from '@bookie/ui/button'`.
- `@bookie/ui/styles.css` loads Tailwind CSS, the theme and the classes of the components. The website imports it in `styles/main.css`.
- `bun run sync`, from `packages/ui`, brings the files to the newest version. A file changed by hand is left alone.
- `noUncheckedIndexedAccess` is off in this package and in the website, because the components are written without that check.

## 4.4 Modules of the API

Each feature has one module, with one controller and one service. `mail` and `pictures` have no routes: other modules use them.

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

```mermaid
flowchart TD
    auth --> users
    auth --> mail
    businesses --> users
    businesses --> pictures
    businesses --> mail
    users --> pictures
    staff --> users
    services --> staff
    resources --> staff
    availability --> staff
    bookings --> availability
    bookings --> staff
    bookings --> users
    bookings --> mail
```

*Figure 4.2. Main dependencies between modules.*

Routes sit under the thing they act on, not under its parent: `/staff/:id`, with the business given as `businessId`, rather than `/businesses/:id/staff/:id`.

## 4.5 Processing of a request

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

*Figure 4.3. Processing of a request.*

A route is private unless it says otherwise. Four decorators change that:

| Decorator | Effect |
| --- | --- |
| `@Public()` | No sign-in needed |
| `@OptionalAuth()` | Visitors are accepted, and a token is checked if there is one |
| `@Roles(...)` | One of these roles is needed |
| `@Abilities(...)` | All of these abilities are needed |

Services check what depends on the data, such as whether the business belongs to the user. Something that belongs to another business answers `NOT_FOUND`, exactly like something that does not exist, so ids give nothing away.

## 4.6 Answers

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

Rely on `code`, which is stable; `message` is written for people. `issues` only comes with `VALIDATION_FAILED`. Unknown fields are refused, not ignored. The codes are in the [API reference](../annexes/c-api-reference.md#c11-error-codes).

Errors from PostgreSQL are translated too. A unique email becomes `EMAIL_ALREADY_USED`, an overlapping booking `SLOT_TAKEN`. An unexpected error is logged and answered as `INTERNAL_ERROR`, without details.

## 4.7 Rate limits

Each IP address may send 100 requests a minute to a route, and 5 to a sensitive one, such as sign-in, registration and passwords. Counters are kept in memory: they restart with the API, and each instance has its own.

## 4.8 Separation of businesses

All businesses share the same tables, and their records carry a `business_id`. This suits many small businesses, and lets a customer see their bookings in all of them.

A query that forgets the business would expose its data. The modules that handle its staff, services, resources, calendar and bookings therefore find it through one shared check that the user belongs to it.

## 4.9 Code conventions

| Subject | Convention |
| --- | --- |
| Folders | No `src` folder. The API imports from its root with `@/` |
| Modules | One controller and one service per module, and the fewest modules possible: features that share the same logic share a module |
| Shared code of the API | `common/`, with one folder per kind: guards, decorators, pipes, filters, interceptors |
| File names | They end with their kind: `bookings.service.ts`, `user.entity.ts` |
| Request shapes | Named `…Dto`, and defined in the kit |
| Types | Declared in the kit, not in the API, except the type of the environment |
| Injected services | Private members, with an underscore: `_usersService` |
| Environment | One `.env` at the root, read through `ConfigService`. The environment is named by `APP_ENV` only |
| Documentation in the code | Every declaration has a doc comment, and files are divided with `//#region` markers |

---

[← Chapter 3](03-technology-stack.md) · [Contents](../README.md) · [Chapter 5 →](05-design-decisions.md)
