# Chapter 6: Sprint 3, Services, resources and availability

## Introduction

Before anyone can book, a business must say what it offers, with whom or what, and when. This sprint delivers that, and the computation of free times.

**Goal:** *visitors see the times at which a service can really start.*

## 6.1 Sprint backlog

| Story | Work |
| --- | --- |
| US-10 | Services: duration, break, price in the currency of the business, performers |
| US-11 | Resource types managed by administrators; resources of each business |
| US-12 | Opening hours by the week, nights included; blocked times, once or weekly |
| US-13 | Computation of free times, across time zones |

## 6.2 Analysis

```mermaid
flowchart LR
    visitor([Visitor])
    staff([Staff])
    manager([Manager])
    admin([Administrator])
    subgraph Offer and calendar
        a((Manage services))
        b((Manage resources))
        c((Set the opening hours))
        d((Block a time for anyone))
        e((Block their own time))
        f((See free times))
        g((Manage resource types))
    end
    manager --> a
    manager --> b
    manager --> c
    manager --> d
    staff --> e
    visitor --> f
    admin --> g
    manager -. inherits .-> staff
```

*Figure 6.1. Use cases of Sprint 3.*

**What a service takes**

| Service | Someone | A resource |
| --- | :-: | :-: |
| Haircut | ✓ | |
| Table | | ✓ |
| Massage | ✓ | ✓ |

**Description of "See free times"**

| | |
| --- | --- |
| Actor | Visitor |
| Precondition | The service is offered to the public |
| Main scenario | 1. They choose a service and a date, and maybe a person or a number of guests. 2. The system reads the opening hours, blocked times and bookings. 3. It gives the possible times, and who is free at each |
| Closed day | An empty list |
| Hidden service or paused business | `NOT_FOUND` |

## 6.3 Design

### 6.3.1 Opening hours belong to the business

Personal weekly schedules were not retained. A person is available when the business is open, unless their time is blocked or booked. A small team thus has one week to maintain, and exceptions only where they exist.

### 6.3.2 Computing the free times

```mermaid
flowchart TD
    A[Opening hours around the date] --> B[Join the ranges that touch]
    B --> C[Take a start every 15 minutes]
    C --> D{Open for the whole service?}
    D -- no --> X[Left out]
    D -- yes --> E{Someone free who performs it?}
    E -- no --> X
    E -- yes, or not needed --> F{A big enough resource free?}
    F -- no --> X
    F -- yes, or not needed --> G[Offered]
```

*Figure 6.2. Computing the free times of a service.*

Nothing is stored, so a change of schedule is visible at once and nothing can be out of date.

### 6.3.3 Time zones

Opening hours are times of day in the time zone of the business, while bookings are instants. Converting at the last moment keeps "09:00" at nine o'clock on the days the clocks change. A night that closes at 02:00 is kept with the day it starts, and joined to the next day when both touch at midnight.

### 6.3.4 Prices

Amounts are integers in the smallest unit of the currency, which avoids rounding errors. The Tunisian dinar has three decimals, so 25 TND is stored as `25000`.

## 6.4 Implementation

> *[Figure 6.3. Screenshot: the free times of a service, from the documentation page.]*

## 6.5 Tests

| Tested | Expected result |
| --- | --- |
| Free times around a lunch break | None runs over it |
| Two ranges that touch, up to midnight | A service can run from one into the other |
| Night from the evening to 02:00 | Times are given on the date they start |
| Day the clocks change | Times remain right |
| Overlapping opening hours | Refused |
| Staff blocking a colleague's time | Refused |
| Resource type suggested by an owner | Unusable until approved |

## 6.6 Review and retrospective

> *[To complete.]*

## Conclusion

The platform knows what is offered and when it is free. The next sprint lets clients take these times.

---

[← Chapter 5](chapter-5-sprint-2-businesses-and-staff.md) · [Contents](../README.md) · [Chapter 7 →](chapter-7-sprint-4-booking-engine.md)
