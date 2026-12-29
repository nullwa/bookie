# Chapter 7: Sprint 4, Booking engine

## Introduction

This sprint is the heart of the project: turning a free time into a booking, and following it until the visit.

**Goal:** *clients book without any risk of double booking, and businesses handle their bookings.*

## 7.1 Sprint backlog

| Story | Work |
| --- | --- |
| US-14 | Booking a time, with a lock and an exclusion constraint |
| US-15 | Bookings that wait for someone to take them, and their automatic assignment |
| US-16 | Moving and cancelling, within the notice of the business |
| US-17 | Confirming, moving and cancelling by the business; lists by date and status |
| US-18 | Booking for a customer, known by phone number |
| US-19 | Rules set by each business |
| US-20 | Attendance and no-shows |

## 7.2 Analysis

```mermaid
flowchart LR
    client([Client])
    staff([Staff])
    clock([Scheduler])
    subgraph Bookings
        a((Book a time))
        b((Move or cancel their booking))
        c((Confirm a booking))
        d((Take or give a booking))
        e((Book for a customer))
        f((Record attendance))
        g((Assign what nobody took))
    end
    client --> a
    client --> b
    staff --> c
    staff --> d
    staff --> e
    staff --> f
    clock --> g
```

*Figure 7.1. Use cases of Sprint 4.*

**Description of "Book a time"**

| | |
| --- | --- |
| Actor | Client |
| Precondition | They are signed in, with a phone number |
| Postcondition | The time is taken for them |
| Main scenario | 1. They choose a service and a free time, and maybe a person or a number of guests. 2. The system locks the calendar of the business. 3. It checks that the time is still free, and chooses a person and a resource if needed. 4. It saves the booking, `pending`. 5. It emails the client |
| Time taken meanwhile | `SLOT_TAKEN` |
| Business with automatic confirmation | The booking is `confirmed` at once |
| No phone number | `PHONE_REQUIRED` |
| Too many bookings to come there | `BOOKING_LIMIT_REACHED` |
| Client blocked by the business | `CUSTOMER_BLOCKED` |

## 7.3 Design

### 7.3.1 Two clients, one time

```mermaid
sequenceDiagram
    actor A as Client A
    actor B as Client B
    participant API
    participant DB as PostgreSQL

    A->>API: Book 10:00
    B->>API: Book 10:00
    API->>DB: A locks the calendar
    API->>DB: B locks the calendar (waits)
    API->>DB: A: free, so save and commit
    API-->>A: Booked
    DB-->>API: B obtains the lock
    API->>DB: B: is it free? No
    API-->>B: 409 SLOT_TAKEN
```

*Figure 7.2. Two clients ask for the same time.*

The lock is taken on the accounts of the team rather than on the business. An owner with two businesses has a single calendar, so a booking in one must wait for a booking in the other. If the code ever missed a case, the [exclusion constraint](chapter-3-architecture-and-design.md#352-prevention-of-double-bookings) would refuse the second booking.

### 7.3.2 Booking without choosing a person

A client often has no preference. Choosing a person immediately would be simple, but would fill one calendar while the team prefers to organize itself. Saving nothing would risk accepting more bookings than people.

The solution lies between the two: the booking **holds** the time of someone who can perform it, without being theirs. If that person is chosen for another booking, the first one moves to someone else who is free. If there is nobody else, the time is not offered.

```mermaid
sequenceDiagram
    actor C as Second client
    participant API
    participant K as Calendar

    Note over K: At 10:00, Grace holds a booking nobody has taken
    C->>API: Book 10:00 with Grace
    API->>K: Can Grace be freed?
    K->>K: Look for someone else free at 10:00
    alt Adam is free
        K-->>API: Move the held booking to Adam
        API-->>C: Booked with Grace
    else Nobody is
        API-->>C: 409 SLOT_TAKEN
    end
```

*Figure 7.3. Making room for a chosen person.*

Two hours before the start, a booking nobody has taken is assigned to whoever holds it.

### 7.3.3 Life of a booking

```mermaid
stateDiagram-v2
    [*] --> pending: a client books
    [*] --> confirmed: the business books, or automatic
    pending --> confirmed: the business confirms
    confirmed --> pending: the client moves it
    pending --> cancelled
    confirmed --> cancelled
    pending --> completed: it ends
    confirmed --> completed: it ends
    pending --> no_show: the customer did not come
    confirmed --> no_show: the customer did not come
    cancelled --> [*]
```

*Figure 7.4. States of a booking.*

The state is computed from dates, not stored. A booking is `completed` as soon as it ends, without any task to run. A pending booking is never cancelled by the system: a business that forgets to confirm still expects its customer.

### 7.3.4 Changing the schedule

When a business closes a day or an employee falls ill, some bookings no longer fit. Cancelling them automatically would be harsh for customers, and refusing the change would be useless, since the absence is real. The change is therefore accepted, and the answer lists the affected bookings for the business to handle.

### 7.3.5 Customers without an account

Someone who calls has no account. The booking is attached to a placeholder, found by its phone number. When a client later registers with that number, they receive its bookings.

The number is not verified, which is a known limit: this could reveal bookings to someone who enters another person's number. It only applies to placeholders, never to a real account.

## 7.4 Implementation

> *[Figure 7.5. Screenshot: booking a time from the documentation page.]*
>
> *[Figure 7.6. Screenshot: the bookings of a business over a week.]*

## 7.5 Tests

This is the most tested part of the platform, with 84 tests. They send real simultaneous requests to a real database.

| Tested | Expected result |
| --- | --- |
| Several clients asking for one time at once | One obtains it |
| Overlapping bookings written directly in the database | Refused by the constraint |
| Team of six, six bookings at the same time | All accepted |
| More simultaneous requests than people or rooms | Never more bookings than the team can do |
| Holder of a booking blocked, deactivated or deleted | Moves to someone else |
| Service that needs a person and a room | Both must be free |
| Customer cancelling inside the notice | Refused, unless they just booked |
| Price of the service changed | The booking keeps its price |
| Opening hours changed | Affected bookings are listed |
| No-show | Frees the rest of the time |

## 7.6 Review and retrospective

> *[To complete.]*

## Conclusion

The engine takes bookings safely and adapts to the way a team works. The next sprint keeps everyone informed.

---

[← Chapter 6](chapter-6-sprint-3-services-and-availability.md) · [Contents](../README.md) · [Chapter 8 →](chapter-8-sprint-5-notifications-and-administration.md)
