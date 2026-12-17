# Chapter 9 — Sprint 6: Dashboards and administration

## Introduction

The last sprint gives each actor the overview they need: business owners follow their activity and revenue, managers consult their clients, and the platform administrator supervises the businesses, the users and the subscription plans (UC-06 — Manage platform configuration).

**Sprint goal:** *statistics for business owners and a back-office for the administrator.*

**Duration:** 2 weeks.

## 9.1 Sprint backlog

| Story | Task | Estimate (h) |
|---|---|:---:|
| US-29 Business statistics | Indicators over a period: bookings, revenue, no-show rate, occupancy, top services | 8 |
| | Charts on the owner's dashboard | 6 |
| US-30 Clients | Client list of a business, with their bookings and spending | 4 |
| US-31 Supervision | Back-office: businesses and users, search, activation and deactivation | 6 |
| US-32 Plans | Subscription plans and their limits (resources, bookings per month) enforced by the API | 6 |
| US-33 Platform indicators | Businesses, users, bookings and payments over time | 3 |
| All | End-to-end tests | 4 |

## 9.2 Analysis

### 9.2.1 Use case diagram of the sprint

```mermaid
flowchart LR
    owner([Business owner])
    manager([Business manager])
    admin([Administrator])

    subgraph Analytics and administration
        s((View business statistics))
        c((View clients))
        b((Supervise businesses))
        u((Supervise users))
        p((Manage subscription plans))
        i((View platform indicators))
    end

    owner --> s
    manager --> c
    admin --> b
    admin --> u
    admin --> p
    admin --> i
```

*Figure 9.1 — Use case diagram of Sprint 6.*

### 9.2.2 Indicators

| Indicator | Definition |
|---|---|
| Bookings | Number of bookings starting in the period, by status |
| Revenue | Sum of captured payments minus refunds, in the period |
| No-show rate | `NO_SHOW` bookings ÷ (`COMPLETED` + `NO_SHOW`) bookings |
| Occupancy | Booked time ÷ available time of the resources, in the period |
| Top services | Services ranked by number of bookings and by revenue |

### 9.2.3 Subscription plans

| Limit | FREE | STANDARD | PREMIUM |
|---|:---:|:---:|:---:|
| Resources | 1 | 5 | Unlimited |
| Bookings per month | 50 | 500 | Unlimited |
| Online payment | ✗ | ✓ | ✓ |
| Statistics | Basic | Full | Full |

*The limits are configured by the administrator; the values above are the initial ones.*

## 9.3 Design

Statistics are computed with SQL aggregations over the bookings and payments of the business, always filtered by `business_id` and by a period expressed in the business's timezone. They read the transactional tables directly, which is sufficient for the expected volume; a materialized summary refreshed periodically is planned if volumes grow (see [Perspectives](11-general-conclusion.md#perspectives)).

Plan limits are checked by the services that create the limited objects (a resource, a booking): exceeding a limit raises `PLAN_LIMIT_REACHED`, so the web application can invite the owner to upgrade.

## 9.4 Implementation

> *[Figure 9.2 — Screenshot of the owner's dashboard with its charts.]*
>
> *[Figure 9.3 — Screenshot of the client list.]*
>
> *[Figure 9.4 — Screenshot of the administration back-office: businesses.]*

## 9.5 Tests

| # | Test | Expected result |
|---|---|---|
| T6-01 | Revenue over a month with one refund | Captured amounts minus the refund |
| T6-02 | No-show rate with 8 completed and 2 no-shows | 20% |
| T6-03 | Statistics of business B requested by an owner of A | `403 FORBIDDEN` |
| T6-04 | Creating a 2nd resource on the FREE plan | `403 PLAN_LIMIT_REACHED` |
| T6-05 | Administrator deactivates a business | Its public page and booking are closed |
| T6-06 | A non-administrator opens the back-office API | `403 FORBIDDEN` |

## 9.6 Sprint review and retrospective

> *[To complete at the end of the sprint.]*

## Conclusion

This sprint delivered the statistics that let owners steer their business and the back-office through which the administrator governs the platform. With it, release R3 — the complete product — is delivered.

---

[← Previous: Chapter 8 — Sprint 5](09-sprint-5-payments-and-notifications.md) · [Contents](README.md) · [Next: General conclusion →](11-general-conclusion.md)
