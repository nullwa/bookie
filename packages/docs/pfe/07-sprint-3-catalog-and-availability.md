# Chapter 6 — Sprint 3: Catalog and availability

## Introduction

Before clients can book, each business must describe **what** it offers and **when**. This sprint delivers the catalog — services and the resources able to deliver them — and the scheduling rules: opening hours, availability per resource and exceptions such as holidays. It implements use case UC-04 of the [System Design & Architecture](../knowledge-base/02-system-design-and-architecture.md#1-use-case).

**Sprint goal:** *businesses describe what they offer and when, and clients can browse it.*

**Duration:** 3 weeks.

## 6.1 Sprint backlog

| Story | Task | Estimate (h) |
|---|---|:---:|
| US-11 Services | `services` table; create, update, deactivate, reorder | 5 |
| US-12 Resources | `resources` and `service_resources` tables; staff resources linked to a member | 6 |
| | Assign the services each resource can deliver | 3 |
| US-13 Availability | `availability_rules` table: weekly hours per resource | 5 |
| | Business opening hours as the default for new resources | 3 |
| | Validation: no overlapping rules for one resource and day | 3 |
| US-14 Exceptions | `availability_exceptions` table: holidays, absences, closures | 4 |
| US-15 Public catalog | Public business page by slug: profile, services, prices | 5 |
| All | End-to-end tests | 6 |

## 6.2 Analysis

### 6.2.1 Use case diagram of the sprint

```mermaid
flowchart LR
    manager([Business manager])
    guest([Guest])

    subgraph Catalog and scheduling
        s((Manage services))
        r((Manage resources))
        a((Assign services to resources))
        h((Define availability))
        e((Record exceptions))
        b((Browse a business))
    end

    manager --> s
    manager --> r
    manager --> a
    manager --> h
    manager --> e
    guest --> b
```

*Figure 6.1 — Use case diagram of Sprint 3.*

### 6.2.2 Textual description: "Define availability"

| | |
|---|---|
| **Actor** | Business manager |
| **Precondition** | The resource exists in the manager's business. |
| **Postcondition** | The resource's weekly availability is saved; availability searches use it immediately. |
| **Nominal scenario** | 1. The manager opens a resource's schedule. 2. They set, for each day, one or more time ranges (e.g. Monday 09:00–13:00 and 14:00–18:00). 3. The system checks that the ranges of a day do not overlap and that each ends after it starts. 4. The system replaces the resource's rules with the new ones, in one transaction. |
| **Alternatives** | 3a. Overlapping or inverted ranges: `VALIDATION_FAILED` with the faulty ranges. |

### 6.2.3 Business rules

| ID | Rule |
|---|---|
| BR-CAT-01 | A service has a duration (5 to 480 minutes, in steps of 5) and a price ≥ 0 with its currency. |
| BR-CAT-02 | A service can be booked only if at least one active resource can deliver it. |
| BR-CAT-03 | A `STAFF` resource is linked to exactly one active member of the business. |
| BR-CAT-04 | Availability rules are expressed in the business's local time; exceptions are absolute instants. |
| BR-CAT-05 | Deactivating a service or a resource never deletes its past bookings. |

## 6.3 Design

### 6.3.1 Class diagram of the sprint

```mermaid
classDiagram
    class Business
    class Service {
        +uuid id
        +string name
        +string description
        +int durationMinutes
        +decimal price
        +string currency
        +int position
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
    Business "1" -- "0..*" Service
    Business "1" -- "0..*" Resource
    Service "*" -- "*" Resource : can be delivered by
    Resource "1" -- "0..*" AvailabilityRule
    Resource "1" -- "0..*" AvailabilityException
```

*Figure 6.2 — Class diagram of Sprint 3.*

### 6.3.2 Time representation

Weekly rules are stored as local times (`time` columns) together with the business's IANA timezone (e.g. `Africa/Tunis`), because "09:00 every Monday" must remain 09:00 across daylight saving changes. Exceptions and, later, bookings are absolute instants (`timestamptz` ranges). The conversion from rules to instants happens when availability is computed, for a given date, in the business's timezone.

## 6.4 Implementation

> *[Figure 6.3 — Screenshot of the services page.]*
>
> *[Figure 6.4 — Screenshot of a resource's weekly schedule editor.]*
>
> *[Figure 6.5 — Screenshot of a business's public page.]*

## 6.5 Tests

| # | Test | Expected result |
|---|---|---|
| T3-01 | Create a service with a duration of 7 minutes | `400 VALIDATION_FAILED` (steps of 5) |
| T3-02 | Overlapping availability ranges on one day | `400 VALIDATION_FAILED` |
| T3-03 | Link a `STAFF` resource to a member of another business | `403 FORBIDDEN` |
| T3-04 | Public page of a business by slug | Profile and active services only |
| T3-05 | Deactivate a service that has bookings | Service hidden from the catalog; bookings kept |

## 6.6 Sprint review and retrospective

> *[To complete at the end of the sprint.]*

## Conclusion

Businesses can now describe their services, the resources that deliver them and when those resources are available. With this information, the next sprint builds the core of the platform: the booking engine.

---

[← Previous: Chapter 5 — Sprint 2](06-sprint-2-businesses-and-staff.md) · [Contents](README.md) · [Next: Chapter 7 — Sprint 4 →](08-sprint-4-booking-engine.md)
