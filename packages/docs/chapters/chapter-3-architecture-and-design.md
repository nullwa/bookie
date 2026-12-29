# Chapter 3: Architecture and design

## Introduction

This chapter justifies the technology choices, then presents the architecture, the domain model and the database. It details the two decisions that matter most here: how businesses are separated, and how double bookings are prevented.

## 3.1 Technology choices

| Concern | Choice | Alternatives | Why |
| --- | --- | --- | --- |
| Language | **TypeScript** | JavaScript, Java | One language and one set of types for the server and the future web application |
| Runtime | **Bun** | Node.js | Runs TypeScript without a build step; includes a package manager, a test runner and argon2id hashing |
| API framework | **NestJS** | Express, Fastify | Modules, dependency injection, and dedicated places for access control, validation and errors |
| Database | **PostgreSQL** | MySQL, MongoDB | Transactions, time ranges, and exclusion constraints, which MySQL and MongoDB lack |
| Data access | **TypeORM** | Prisma, Drizzle | Entities written as classes, integrated with NestJS; can declare exclusion constraints |
| Validation | **Zod** | class-validator | One schema gives the check and the type, and works in a browser too |
| Monorepo | **Turborepo** | Nx | Few concepts; runs only the tasks that are needed |

## 3.2 Physical architecture

```mermaid
flowchart LR
    web[Web application<br/>planned]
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

*Figure 3.1. Physical architecture.*

The API holds every rule. A web or mobile application only presents them, and can be replaced without weakening the platform.

## 3.3 Logical architecture

### 3.3.1 Repository

The code is one repository with several packages:

- **`apps/api`**, the API;
- **`packages/kit`**, the types, validation schemas, constants and email templates shared with future applications;
- **`packages/config-ts`**, the compiler settings;
- **`packages/docs`**, this report and its annexes.

### 3.3.2 Modules

The API is divided by domain. Each module has a controller, which receives requests, and a service, which applies the rules.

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

*Figure 3.2. Modules of the API and their main dependencies.*

### 3.3.3 Processing of a request

```mermaid
flowchart LR
    A[Request] --> B[Rate limit]
    B --> C[Authentication]
    C --> D[Role and abilities]
    D --> E[Validation]
    E --> F[Controller and service]
    F --> G[Success answer]
    B & C & D & E & F -. error .-> H[Error answer]
```

*Figure 3.3. Processing of a request.*

These steps are global: a new route is private, validated and formatted without its author having to think about it. Every answer has the same shape, and every error a stable code ([Annex C](../annexes/annex-c-architecture.md#answers)).

## 3.4 Domain model

The domain was first explored with a sketch.

![Sketch of the domain: a business, its employees, its resources, their slots, and clients who book them](../figures/domain-sketch.png)

*Figure 3.4. First sketch of the domain, in the early days of the project.*

The model that was built keeps its main ideas and changes three:

- slots are not stored but computed, so they never contradict the schedule;
- a service, absent from the sketch as an entity, links a booking to its duration, price and performers;
- a booking takes a person, a resource, or both, instead of a resource "held by" an employee.

```mermaid
classDiagram
    direction LR
    class User {
        email
        firstName
        lastName
        phone
        role
        plan
        isActive
    }
    class Business {
        name
        slug
        timezone
        currency
        bookingRules
        pausedAt
    }
    class Staff
    class Service {
        name
        duration
        breakAfter
        price
        isActive
    }
    class ResourceType {
        name
        isApproved
    }
    class Resource {
        name
        capacity
    }
    class Availability {
        type
        hours or period
        weekly
        reason
    }
    class Booking {
        startsAt
        endsAt
        guests
        price
        isAssigned
        confirmedAt
        cancelledAt
        came
        status()
    }
    User "1" -- "*" Business : owns
    User "1" -- "*" Staff : works as
    Business "1" -- "1..*" Staff : employs
    Business "1" -- "*" Service : offers
    Business "1" -- "*" Resource : has
    Business "1" -- "*" Availability : opens and blocks
    ResourceType "1" -- "*" Resource : classifies
    Service "*" -- "0..1" ResourceType : books
    Staff "*" -- "*" Service : performs
    User "1" -- "*" Booking : is the customer of
    Service "1" -- "*" Booking : is booked in
    Staff "0..1" -- "*" Booking : is busy with
    Resource "0..1" -- "*" Booking : is taken by
```

*Figure 3.5. Class diagram of the domain.*

## 3.5 Database

The complete schema is in the [data model](../annexes/annex-d-data-model.md).

### 3.5.1 Separation of businesses

| Strategy | Isolation | Cost | Chosen |
| --- | --- | --- | :-: |
| One database per business | Strongest | One to create, update and back up for each | |
| One schema per business | Strong | Each change repeated in every schema | |
| **Shared tables with a `business_id`** | Logical | One schema | ✓ |

Shared tables suit many small businesses, and let a customer see their bookings in all of them. The risk is a query that forgets the business. The modules that handle its staff, services, resources, calendar and bookings therefore find it through one shared method, which checks that the user belongs to it. A record of another business answers exactly like one that does not exist.

### 3.5.2 Prevention of double bookings

Checking that a time is free, then saving the booking, is not enough: two requests can both check before either saves. Two mechanisms are combined.

**A lock per business** orders the requests that take a time. The second one waits, then sees the booking of the first. This gives correct answers, and allows rules that concern the whole team.

**An exclusion constraint** makes an overlap impossible in the database, whatever the code does:

```sql
EXCLUDE USING gist (
  staff_id WITH =,
  tstzrange(starts_at, COALESCE(busy_until, ends_at)) WITH &&
) WHERE (cancelled_at IS NULL AND came IS NOT FALSE)
```

It reads: refuse two rows with the same person and overlapping periods, ignoring cancelled bookings and no-shows. A second one does the same for resources.

### 3.5.3 History

A past booking must still say who did what, and at which price. The price is copied into the booking. A service, person or business that has bookings is hidden rather than removed. When someone deletes their account, their personal data is erased and the booking remains, under the name "Deleted account".

## Conclusion

The architecture concentrates the rules in the API, and leaves the last word on double bookings to the database. The next chapters present its construction, sprint by sprint.

---

[← Chapter 2](chapter-2-requirements.md) · [Contents](../README.md) · [Chapter 4 →](chapter-4-sprint-1-authentication.md)
