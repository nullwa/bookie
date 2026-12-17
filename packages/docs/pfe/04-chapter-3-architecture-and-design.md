# Chapter 3 — Architecture and design

## Introduction

This chapter presents the technical foundations of Bookie. It justifies the technology choices, describes the physical and logical architecture, and details the domain model and the database design, including the two design decisions that matter most for a booking platform: the isolation of tenants and the prevention of double bookings.

## 3.1 Technology choices

### 3.1.1 Language: TypeScript

The whole platform — API, web application and shared package — is written in **TypeScript**. A single language across the stack lets the API and the web application share types and validation schemas, so that a change to a request shape is caught by the compiler on both sides.

### 3.1.2 Comparative choices

| Concern | Options considered | Choice | Justification |
|---|---|---|---|
| Runtime and package manager | Node.js + npm/pnpm, **Bun** | **Bun 1.4** | Runs TypeScript directly (no build step for the API), fast installs and tests, built-in password hashing (argon2id). |
| Monorepo tooling | Nx, **Turborepo** | **Turborepo** | Simple task pipeline and caching across workspaces, no framework lock-in. |
| API framework | Express, Fastify, **NestJS** | **NestJS 12** | Modular structure, dependency injection, guards, pipes, interceptors and filters that map directly onto cross-cutting concerns (auth, validation, errors). |
| Database | MySQL, MongoDB, **PostgreSQL** | **PostgreSQL** | Relational integrity for bookings and payments, transactions, range types and exclusion constraints that prevent double bookings at the database level. |
| Data access | TypeORM, Prisma, **Drizzle ORM** | **Drizzle ORM** | SQL-like, fully typed queries without code generation; schema in TypeScript; versioned migrations with drizzle-kit. |
| Validation | class-validator, **Zod** | **Zod 4** | Schemas that are both runtime validators and TypeScript types, shareable with the web application's forms. |
| Web application | Angular, React + Vite, **Next.js** | **Next.js** | React with server rendering for public business pages (indexable by search engines) and a rich client dashboard. |
| Local payment | — | **ClicToPay** | Card payment gateway for payments in Tunisian dinars. |
| International payment | PayPal, **Stripe** | **Stripe** | Complete API, webhooks, broad card support. |

## 3.2 Physical architecture

```mermaid
flowchart LR
    subgraph Client side
        browser[Browser<br/>desktop or mobile]
    end
    subgraph Bookie
        web[Next.js web application]
        api[NestJS API<br/>on Bun]
        db[(PostgreSQL)]
    end
    subgraph External services
        ctp[ClicToPay]
        stripe[Stripe]
        mail[Email service]
        google[Google OAuth]
    end

    browser -- HTTPS --> web
    browser -- HTTPS, httpOnly cookies --> api
    api -- SQL --> db
    api -- payments, refunds --> ctp
    api -- payments, refunds --> stripe
    ctp -- payment result --> api
    stripe -- webhooks --> api
    api -- emails --> mail
    api -- OAuth 2.0 + PKCE --> google
```

*Figure 3.1 — Physical architecture.*

The web application and the API are served from the same site (for example `bookie.tn` and `api.bookie.tn`), which allows the session cookies to be `SameSite=Lax` and `HttpOnly`.

## 3.3 Logical architecture

### 3.3.1 Monorepo organization

```
bookie/
├── apps/
│   ├── api/                 # NestJS API
│   └── web/                 # Next.js web application
├── packages/
│   ├── kit/                 # @bookie/kit: types, constants, Zod schemas shared by api and web
│   ├── config-ts/           # shared TypeScript configurations
│   └── docs/                # documentation (this report, the knowledge base)
└── turbo.json               # task pipeline
```

The **`@bookie/kit`** package is the contract between the API and the web application. It contains:

- the **response envelope** types (`ApiSuccess<T>`, `ApiError`, `ApiResponse<T>`);
- the **error codes** with their HTTP status and default message (`API_ERRORS`);
- the **Zod schemas** of every request body, used by the API to validate input and by the web application to validate forms;
- the **`createZodDto`** helper, which turns a schema into a class the API can use as a parameter type.

### 3.3.2 API organization

The API follows NestJS's modular architecture. Cross-cutting concerns live in `common/`, infrastructure in `config/` and `database/`, and each business domain in its own module:

```
apps/api/
├── main.ts                  # bootstrap: helmet, CORS, shutdown hooks
├── app.module.ts            # global guards, pipe, interceptor, filter
├── config/                  # environment validation (Zod), drizzle-kit configuration
├── database/                # connection pool, schema registry, migrations
├── common/
│   ├── decorators/          # @Public(), @Roles(), @BusinessRoles(), @CurrentUser()
│   ├── exceptions/          # ApiException, ValidationException
│   ├── filters/             # ApiExceptionFilter
│   ├── guards/              # authentication and authorization guards
│   ├── interceptors/        # ResponseInterceptor
│   └── pipes/               # ZodValidationPipe
└── modules/
    ├── identity/            # users, authentication, sessions
    ├── organizations/       # businesses, members, invitations
    ├── catalog/             # services, resources
    ├── scheduling/          # opening hours, availability, exceptions
    ├── bookings/            # reservations, bookings
    ├── billing/             # payments, refunds, invoices, payment providers
    ├── notifications/       # emails, reminders
    ├── analytics/           # statistics
    └── administration/      # platform back-office
```

Each module is layered the same way: an HTTP layer (controllers and DTOs), an application layer (services implementing the use cases), and an infrastructure layer (Drizzle tables, repositories, external adapters).

### 3.3.3 Request processing pipeline

Every request crosses the same sequence of NestJS components, registered globally:

```mermaid
flowchart TD
    req[HTTP request] --> mw[Middleware<br/>helmet, CORS, cookies, body parser]
    mw --> g1[ThrottlerGuard<br/>rate limiting]
    g1 --> g2[AuthGuard<br/>session cookie → current user]
    g2 --> g3[RolesGuard / BusinessRolesGuard<br/>authorization]
    g3 --> pipe[ZodValidationPipe<br/>validates body, query, params]
    pipe --> handler[Controller → service]
    handler --> int[ResponseInterceptor<br/>wraps the result as ApiSuccess]
    int --> res[HTTP response]
    g1 & g2 & g3 & pipe & handler -. error .-> filter[ApiExceptionFilter<br/>formats every error as ApiError]
    filter --> res
```

*Figure 3.2 — Request processing pipeline.*

## 3.4 Domain model

### 3.4.1 Initial domain analysis

The domain was first explored with the business, on the sketch below, then formalized in the conceptual class diagram of the knowledge base.

![Domain sketch](../knowledge-base/assets/domain-sketch.png)

*Figure 3.3 — Initial domain sketch: a business, its employees, its resources and their slots, and clients making reservations.*

![Conceptual class diagram](../knowledge-base/assets/class-diagram.png)

*Figure 3.4 — Conceptual class diagram (knowledge base).*

### 3.4.2 Refined class diagram

The refined model separates the platform level (users) from the tenant level (everything that belongs to a business), and generalizes the "employee" of the sketch into a **membership** carrying a business role, and the "resource" into a typed resource that may be a staff member, a room or a piece of equipment.

```mermaid
classDiagram
    direction LR

    class User {
        +uuid id
        +string email
        +string firstName
        +string lastName
        +PlatformRole role
        +datetime emailVerifiedAt
        +bool isActive
    }
    class Business {
        +uuid id
        +string name
        +string slug
        +string address
        +string phone
        +string taxId
        +string timezone
        +SubscriptionTier tier
        +bool autoAssign
        +bool paymentRequired
        +int cancellationWindowHours
        +bool isActive
    }
    class BusinessMember {
        +BusinessRole role
        +bool isActive
    }
    class Service {
        +uuid id
        +string name
        +int durationMinutes
        +decimal price
        +string currency
        +bool isActive
    }
    class Resource {
        +uuid id
        +string name
        +ResourceType type
        +int capacity
        +bool isActive
    }
    class AvailabilityRule {
        +DayOfWeek dayOfWeek
        +time startTime
        +time endTime
    }
    class AvailabilityException {
        +datetime startsAt
        +datetime endsAt
        +string reason
    }
    class Reservation {
        +uuid id
        +datetime startsAt
        +datetime endsAt
        +ReservationStatus status
        +datetime expiresAt
    }
    class Booking {
        +uuid id
        +string confirmationCode
        +BookingStatus status
        +datetime confirmedAt
        +datetime cancelledAt
    }
    class Payment {
        +uuid id
        +PaymentProvider provider
        +decimal amount
        +string currency
        +PaymentStatus status
        +string providerReference
    }
    class Invoice {
        +uuid id
        +string number
        +datetime issuedAt
        +decimal total
    }

    User "1" -- "0..1" BusinessMember : works as
    Business "1" -- "1..*" BusinessMember : employs
    Business "1" -- "0..*" Service : offers
    Business "1" -- "0..*" Resource : owns
    Resource "0..1" -- "0..1" BusinessMember : is (if STAFF)
    Service "*" -- "*" Resource : can be delivered by
    Resource "1" -- "0..*" AvailabilityRule : available during
    Resource "1" -- "0..*" AvailabilityException : unavailable during
    User "1" -- "0..*" Reservation : makes
    Reservation "*" -- "1" Service : for
    Reservation "*" -- "1" Resource : occupies
    Reservation "1" -- "0..1" Booking : converts to
    Booking "1" -- "0..*" Payment : settled by
    Payment "1" -- "0..1" Invoice : generates
```

*Figure 3.5 — Refined class diagram.*

### 3.4.3 Enumerations

| Enumeration | Values |
|---|---|
| PlatformRole | `admin`, `user` |
| BusinessRole | `owner`, `manager`, `staff` |
| SubscriptionTier | `FREE`, `STANDARD`, `PREMIUM` |
| ResourceType | `STAFF`, `ROOM`, `EQUIPMENT`, `TABLE` |
| DayOfWeek | `MONDAY` … `SUNDAY` |
| ReservationStatus | `LOCKED`, `EXPIRED`, `CANCELLED`, `CONVERTED` |
| BookingStatus | `CONFIRMED`, `CHECKED_IN`, `COMPLETED`, `NO_SHOW`, `CANCELLED` |
| PaymentStatus | `PENDING`, `AUTHORIZED`, `CAPTURED`, `REFUNDED`, `FAILED` |
| PaymentProvider | `CLICTOPAY`, `STRIPE` |

## 3.5 Database design

### 3.5.1 Entity-relationship model

```mermaid
erDiagram
    users ||--o| business_members : "works as"
    businesses ||--|{ business_members : employs
    businesses ||--o{ services : offers
    businesses ||--o{ resources : owns
    services ||--o{ service_resources : "delivered by"
    resources ||--o{ service_resources : delivers
    resources ||--o{ availability_rules : has
    resources ||--o{ availability_exceptions : has
    users ||--o{ reservations : makes
    reservations ||--o| bookings : "converts to"
    reservations ||--o| resource_occupancies : holds
    bookings ||--o{ payments : "settled by"
    payments ||--o| invoices : generates
    users ||--o{ refresh_tokens : has
    users ||--o{ auth_tokens : has

    users {
        uuid id PK
        text email UK
        text password_hash
        text role
        timestamptz email_verified_at
    }
    businesses {
        uuid id PK
        text name
        text slug UK
        text timezone
        text tier
        bool auto_assign
    }
    business_members {
        uuid user_id PK, FK
        uuid business_id FK
        text role
    }
    services {
        uuid id PK
        uuid business_id FK
        int duration_minutes
        numeric price
    }
    resources {
        uuid id PK
        uuid business_id FK
        text type
        uuid member_user_id FK
    }
    service_resources {
        uuid service_id PK, FK
        uuid resource_id PK, FK
    }
    availability_rules {
        uuid id PK
        uuid resource_id FK
        smallint day_of_week
        time start_time
        time end_time
    }
    availability_exceptions {
        uuid id PK
        uuid resource_id FK
        tstzrange during
    }
    reservations {
        uuid id PK
        uuid business_id FK
        uuid client_id FK
        uuid service_id FK
        uuid resource_id FK
        tstzrange during
        text status
        timestamptz expires_at
    }
    resource_occupancies {
        uuid reservation_id PK, FK
        uuid resource_id FK
        tstzrange during
    }
    bookings {
        uuid id PK
        uuid reservation_id FK
        uuid business_id FK
        text status
        text confirmation_code UK
    }
    payments {
        uuid id PK
        uuid booking_id FK
        text provider
        numeric amount
        text status
    }
    invoices {
        uuid id PK
        uuid payment_id FK
        text number UK
    }
    refresh_tokens {
        uuid id PK
        uuid user_id FK
        text token_hash UK
    }
    auth_tokens {
        uuid id PK
        uuid user_id FK
        text type
        text token_hash UK
    }
```

*Figure 3.6 — Entity-relationship model.*

Conventions: primary keys are UUIDs; columns are `snake_case` while the TypeScript properties are `camelCase`; instants are stored as `timestamptz` in UTC and converted to the business's timezone for display; amounts are `numeric` with their currency.

### 3.5.2 Multi-tenancy strategy

Three strategies were considered for isolating businesses:

| Strategy | Isolation | Cost and complexity | Retained |
|---|---|---|:---:|
| One database per tenant | Strongest | High: one database to create, migrate and back up per business | ✗ |
| One schema per tenant | Strong | Medium: migrations run once per schema | ✗ |
| **Shared tables with a `business_id` column** | Logical | Low: one schema, one migration | ✓ |

The shared-table strategy suits a platform with many small tenants. Its risk — a query forgetting to filter by business — is mitigated at two levels: the `BusinessRolesGuard` checks that the user belongs to the business named in the route, and every repository method of a tenant module takes the `businessId` as a mandatory parameter.

### 3.5.3 Prevention of double bookings

Checking availability in the application and then inserting the booking is not enough: two clients can pass the check at the same moment and both insert. The guarantee is therefore enforced by PostgreSQL itself, with an **exclusion constraint** on the table of occupied time ranges:

```sql
CREATE EXTENSION IF NOT EXISTS btree_gist;

ALTER TABLE resource_occupancies
  ADD CONSTRAINT no_overlapping_occupancy
  EXCLUDE USING gist (resource_id WITH =, during WITH &&);
```

Two rows for the same resource whose time ranges overlap (`&&`) are rejected, whatever the number of concurrent transactions. A row is inserted when a slot is locked and deleted when the reservation expires or is cancelled; the API translates the constraint violation into the error `SLOT_TAKEN`. The full mechanism is detailed in [Sprint 4](08-sprint-4-booking-engine.md).

## 3.6 API design conventions

- **Resources and verbs**: REST style; plural nouns; tenant resources nested under their business (`/businesses/:businessId/services`).
- **Envelope**: every success is `{ "success": true, "data": ... }`; every error is `{ "success": false, "error": { "status", "code", "message", "issues"? } }`.
- **Error codes**: stable codes defined once in `@bookie/kit` (`API_ERRORS`), each with its HTTP status and a default message; listed in [Appendix C](13-appendices.md#appendix-c--error-codes).
- **Validation**: request bodies are validated against strict Zod schemas — unknown fields are rejected — and invalid fields are returned in `issues`.
- **Dates**: ISO 8601 in UTC (`2026-03-14T09:00:00Z`).

## Conclusion

This chapter justified the technology stack, presented the architecture of the platform, and detailed its domain model and database, with two key decisions: shared tables scoped by business for multi-tenancy, and a database constraint against double bookings. The following chapters describe the sprints that implemented this design, starting with the foundations and authentication.

---

[← Previous: Chapter 2 — Requirements](03-chapter-2-requirements.md) · [Contents](README.md) · [Next: Chapter 4 — Sprint 1 →](05-sprint-1-authentication.md)
