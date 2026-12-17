# Chapter 7 — Sprint 4: Booking engine

## Introduction

This sprint delivers the core of Bookie: computing availability, holding a slot while the client confirms, converting it into a booking, and managing bookings over their life cycle. It implements use cases UC-01 (Consult availability), UC-02 (Create reservation) and UC-05 (Monitor and manage bookings) of the [System Design & Architecture](../knowledge-base/02-system-design-and-architecture.md#1-use-case), and the confirmation part of UC-03 that requires no payment. Its main technical challenge is the reliability requirement NFR-03: **two bookings can never occupy the same resource at the same time, even under concurrent requests.**

**Sprint goal:** *clients book without any risk of double booking, and businesses manage their bookings.*

**Duration:** 3 weeks.

## 7.1 Sprint backlog

| Story | Task | Estimate (h) |
|---|---|:---:|
| US-16 Availability | Availability algorithm: rules − exceptions − occupancies, cut into slots | 12 |
| | Availability endpoint for a service, a date and an optional resource | 3 |
| US-17 Slot lock | `reservations` and `resource_occupancies` tables; exclusion constraint | 5 |
| | Reservation endpoint: lock for 10 minutes, `SLOT_TAKEN` on conflict | 5 |
| | Scheduled job releasing expired reservations | 3 |
| | Confirmation without payment: reservation → booking | 3 |
| US-18 Automatic assignment | Choose the least-loaded available resource when none is chosen | 5 |
| US-19 Reschedule and cancel | Policy check (cancellation window), move the occupancy atomically | 6 |
| US-20 Booking calendar | Bookings of the business by day and week, filters by resource and status | 6 |
| US-21 Booking on behalf | Staff creates a booking for an existing or new client | 3 |
| US-22 Booking statuses | Check-in, completed, no-show transitions | 2 |
| All | End-to-end tests, including concurrent reservations | 8 |

## 7.2 Analysis

### 7.2.1 Use case diagram of the sprint

```mermaid
flowchart LR
    client([Client])
    staff([Business staff])
    manager([Business manager])
    clock([Scheduler])

    subgraph Bookings
        a((Consult availability))
        r((Reserve a slot))
        c((Confirm the booking))
        m((Reschedule or cancel))
        h((View booking history))
        k((Manage bookings in a calendar))
        o((Book on behalf of a client))
        s((Update a booking's status))
        x((Release expired reservations))
    end

    client --> a
    client --> r
    client --> c
    client --> m
    client --> h
    staff --> o
    staff --> s
    manager --> k
    clock --> x
    r -. include .-> a
```

*Figure 7.1 — Use case diagram of Sprint 4.*

### 7.2.2 Textual description: "Reserve a slot" (UC-02)

| | |
|---|---|
| **Actor** | Client |
| **Precondition** | The client is signed in and their email is verified; the service is active. |
| **Postcondition** | The slot is held for the client for 10 minutes. |
| **Nominal scenario** | 1. The client chooses a service, a date and one of the available times (UC-01), optionally an employee. 2. If no employee is chosen and the business has automatic assignment enabled, the system picks the available resource with the fewest bookings that day. 3. In one transaction, the system creates a `LOCKED` reservation expiring in 10 minutes and inserts the occupancy of the resource. 4. The system returns the reservation and its expiry time. |
| **Alternatives** | 3a. The occupancy conflicts with another (the slot was just taken): the transaction is rolled back; `SLOT_TAKEN`; the client is shown the refreshed availability. 1a. Unverified email: `EMAIL_NOT_VERIFIED`. |

### 7.2.3 Business rules

| ID | Rule |
|---|---|
| BR-BKG-01 | A resource cannot be occupied by two reservations or bookings whose time ranges overlap. |
| BR-BKG-02 | A `LOCKED` reservation not confirmed within 10 minutes becomes `EXPIRED` and its slot is released. |
| BR-BKG-03 | Slots start on a grid of 15 minutes from the start of each availability range; a slot fits entirely within one range. |
| BR-BKG-04 | A slot cannot be booked in the past, nor less than the business's minimum notice (default: 1 hour) ahead. |
| BR-BKG-05 | A client can cancel or reschedule free of charge up to the business's cancellation window (default: 24 hours) before the start. |
| BR-BKG-06 | A booking moves only along the transitions of Figure 7.4. |
| BR-BKG-07 | Each booking gets a short unique confirmation code (e.g. `BK-7F3K2Q`). |

## 7.3 Design

### 7.3.1 Availability algorithm

For a service, a date and a candidate resource:

1. Take the resource's **availability rules** for that day of the week and convert them to instants in the business's timezone.
2. Subtract the resource's **exceptions** (holidays, absences) overlapping the day.
3. Subtract the resource's **occupancies** (locked reservations and active bookings) overlapping the day.
4. Cut the remaining free ranges into **slots** of the service's duration, starting on the 15-minute grid (BR-BKG-03).
5. Remove slots in the past or within the minimum notice (BR-BKG-04).

When no resource is chosen, the algorithm runs for every active resource able to deliver the service, and a time is available if at least one resource is free. The three reads of steps 1 to 3 are one query each for all candidate resources, so the computation does not grow with the number of slots.

### 7.3.2 Sequence diagram: reserve a slot under concurrency

```mermaid
sequenceDiagram
    actor C1 as Client 1
    actor C2 as Client 2
    participant B as BookingsService
    participant DB as PostgreSQL

    par
        C1->>B: reserve(service, 10:00, resource R)
        B->>DB: BEGIN → INSERT reservation (LOCKED),<br/>INSERT occupancy (R, 10:00–10:30)
    and
        C2->>B: reserve(service, 10:00, resource R)
        B->>DB: BEGIN → INSERT reservation (LOCKED),<br/>INSERT occupancy (R, 10:00–10:30)
    end
    DB-->>B: Client 1: COMMIT ✓
    DB-->>B: Client 2: exclusion constraint violated → ROLLBACK
    B-->>C1: 201 reservation, held for 10 minutes
    B-->>C2: 409 SLOT_TAKEN
```

*Figure 7.2 — Two clients reserving the same slot at the same moment.*

The exclusion constraint presented in [Chapter 3](04-chapter-3-architecture-and-design.md#353-prevention-of-double-bookings) decides between the two transactions: whichever commits first wins, and the other fails without any application-level locking.

### 7.3.3 State diagram: reservation

```mermaid
stateDiagram-v2
    [*] --> LOCKED : client reserves
    LOCKED --> CONVERTED : confirmed (with or without payment)
    LOCKED --> EXPIRED : 10 minutes elapsed
    LOCKED --> CANCELLED : client abandons
    CONVERTED --> [*]
    EXPIRED --> [*]
    CANCELLED --> [*]
```

*Figure 7.3 — Life cycle of a reservation. On `EXPIRED` and `CANCELLED`, the occupancy is deleted.*

### 7.3.4 State diagram: booking

```mermaid
stateDiagram-v2
    [*] --> CONFIRMED : reservation converted
    CONFIRMED --> CONFIRMED : rescheduled
    CONFIRMED --> CHECKED_IN : client arrives
    CONFIRMED --> NO_SHOW : client did not come
    CONFIRMED --> CANCELLED : cancelled by client or business
    CHECKED_IN --> COMPLETED : service delivered
    COMPLETED --> [*]
    NO_SHOW --> [*]
    CANCELLED --> [*]
```

*Figure 7.4 — Life cycle of a booking.*

## 7.4 Implementation

The reservation is created in a single transaction; the database's answer decides whether the slot was still free:

```ts
async reserve(clientId: string, input: ReserveInput): Promise<Reservation> {
  try {
    return await this.db.transaction(async (tx) => {
      const [reservation] = await tx.insert(reservations).values({
        ...input,
        clientId,
        status: 'LOCKED',
        expiresAt: addMinutes(new Date(), 10),
      }).returning()

      await tx.insert(resourceOccupancies).values({
        reservationId: reservation.id,
        resourceId: input.resourceId,
        during: input.during,
      })
      return reservation
    })
  } catch (error) {
    if (isExclusionViolation(error, 'no_overlapping_occupancy')) {
      throw new ApiException('SLOT_TAKEN')
    }
    throw error
  }
}
```

> *[Figure 7.5 — Screenshot of the availability picker on the client side.]*
>
> *[Figure 7.6 — Screenshot of the reservation summary with its countdown.]*
>
> *[Figure 7.7 — Screenshot of the business's booking calendar.]*

## 7.5 Tests

| # | Test | Expected result |
|---|---|---|
| T4-01 | Availability of a resource with rules 09:00–12:00, a 30-minute service | Slots 09:00, 09:15, … 11:30 |
| T4-02 | Availability on a day with an exception covering 10:00–11:00 | No slot overlapping 10:00–11:00 |
| T4-03 | Availability with an existing booking at 09:30–10:00 | No slot overlapping it |
| T4-04 | 20 concurrent reservations of the same slot | Exactly 1 succeeds, 19 receive `SLOT_TAKEN` |
| T4-05 | Reservation not confirmed for 10 minutes | `EXPIRED`; the slot is available again |
| T4-06 | Automatic assignment with two free employees | The one with fewer bookings that day |
| T4-07 | Cancellation inside the cancellation window | Refused for the client; allowed for the business |
| T4-08 | Transition `COMPLETED` → `CANCELLED` | `409 CONFLICT` |
| T4-09 | Reservation by a client with an unverified email | `403 EMAIL_NOT_VERIFIED` |

## 7.6 Sprint review and retrospective

> *[To complete at the end of the sprint.]*

## Conclusion

This sprint delivered the booking engine: an availability computation combining rules, exceptions and occupancies; a slot lock that guarantees, at the database level, that no resource is ever double-booked; and the management of bookings over their life cycle. Release R2 — the minimum viable product — is complete. The next sprint adds online payment and notifications.

---

[← Previous: Chapter 6 — Sprint 3](07-sprint-3-catalog-and-availability.md) · [Contents](README.md) · [Next: Chapter 8 — Sprint 5 →](09-sprint-5-payments-and-notifications.md)
