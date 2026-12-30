# Chapter 2: Requirements

This chapter lists who uses the platform and what it must do. Every requirement below comes from a product decision, and carries its state: **Done** means built and tested in the API, **Planned** means decided but not built.

## 2.1 Actors

| Actor | Description |
| --- | --- |
| Visitor | Browses businesses, services and free times without an account |
| Client | Books for themselves, and manages their own bookings |
| Staff | Works for one business: handles its bookings and blocks their own time |
| Manager | Works for one business: also manages its services, resources, calendar and staff members |
| Owner | Owns one or more businesses: also configures them and appoints managers. Counts as staff, and can perform services |
| Administrator | Runs the platform: accounts, plans and resource types |

Three external systems take part: Google, which vouches for an identity; an SMTP server, which delivers emails; and the scheduler inside the API, which runs time-based work.

```mermaid
flowchart LR
    visitor([Visitor])
    client([Client])
    staff([Staff])
    manager([Manager])
    owner([Owner])
    admin([Administrator])

    subgraph Bookie
        browse((Browse and see free times))
        book((Book, move, cancel))
        handle((Handle the bookings of the business))
        behalf((Book for a customer))
        own((Block their own time))
        offer((Manage services and resources))
        calendar((Manage hours and blocked times))
        team((Manage staff accounts))
        business((Configure and pause the business))
        platform((Manage accounts, plans and resource types))
    end

    visitor --> browse
    client --> book
    staff --> handle
    staff --> behalf
    staff --> own
    manager --> offer
    manager --> calendar
    manager --> team
    owner --> business
    admin --> platform
    client -. inherits .-> visitor
    manager -. inherits .-> staff
    owner -. inherits .-> manager
```

*Figure 2.1. Actors and use cases.*

## 2.2 Functional requirements

### Accounts

| ID | Requirement | State |
| --- | --- | :-: |
| ACC-1 | Register as a client or an owner. A client gives a phone number | Done |
| ACC-2 | Sign in with a password or with Google, and link or unlink a Google account | Done |
| ACC-3 | Verify an email address. An owner must before signing in; a client need not | Done |
| ACC-4 | Recover, set and change a password | Done |
| ACC-5 | See the devices signed in, and sign out one or all of them | Done |
| ACC-6 | Edit one's profile and picture, and delete one's account | Done |
| ACC-7 | Change one's email address | Planned |

### Businesses and staff

| ID | Requirement | State |
| --- | --- | :-: |
| BUS-1 | Create and configure a business. The standard plan allows one, the enterprise plan several | Done |
| BUS-2 | Create staff accounts directly, without invitation or email verification | Done |
| BUS-3 | Deactivate or delete a staff account when the person leaves; it never becomes a client account | Done |
| BUS-4 | Present the business with a logo and up to ten photos | Done |
| BUS-5 | List the customers of the business, and block one for that business only | Done |
| BUS-6 | Pause a business. It is deleted after 30 days, following two warnings | Done |

### Services, resources and calendar

| ID | Requirement | State |
| --- | --- | :-: |
| CAL-1 | Define services with a duration, a break, a price and who performs them | Done |
| CAL-2 | Define resources. Administrators keep one list of types; an owner can suggest one | Done |
| CAL-3 | Set the opening hours of the business, including hours that end after midnight | Done |
| CAL-4 | Block a time for the business, a person or a resource, once or every week | Done |
| CAL-5 | See the free times of a service without an account | Done |

### Bookings

| ID | Requirement | State |
| --- | --- | :-: |
| BOOK-1 | Book a service, choosing the person or leaving it open | Done |
| BOOK-2 | Never give the same person or resource to two bookings at once | Done |
| BOOK-3 | Never accept more bookings at one time than the team can perform | Done |
| BOOK-4 | Approve bookings by hand, or automatically if the business chooses to | Done |
| BOOK-5 | Move or cancel a booking, up to the notice set by the business | Done |
| BOOK-6 | Book on behalf of a customer who calls or walks in | Done |
| BOOK-7 | Record who came and who did not | Done |
| BOOK-8 | Show the bookings affected by a change to the calendar, and cancel none of them | Done |
| BOOK-9 | Set per business the notice, how far ahead clients book, and how many bookings they can hold | Done |
| BOOK-10 | Assign open bookings automatically, choosing the best person rather than whoever holds the time | Planned |

### Notifications and payment

| ID | Requirement | State |
| --- | --- | :-: |
| NOT-1 | Email the customer when a booking is received, confirmed, changed or cancelled, and the day before | Done |
| NOT-2 | Remind the owner of bookings waiting for approval, grouped in one email | Done |
| NOT-3 | Notify customers by SMS | Planned |
| NOT-4 | Send push notifications, once the web application exists | Planned |
| PAY-1 | Pay online with ClicToPay in Tunisia, and with Stripe internationally | Planned |

## 2.3 Quality requirements

| Subject | Requirement | How it is met |
| --- | --- | --- |
| Consistency | Two simultaneous requests cannot take the same time | [Lock and exclusion constraints](09-availability-and-bookings.md#98-no-double-bookings) |
| Isolation | A user reaches only the businesses they belong to | Membership is checked in the services; anything else answers `NOT_FOUND` |
| Revocation | A sign-out, deactivation or change of role applies to the next request | The account and session are [read on every request](07-accounts-and-access.md#74-sessions) |
| Traceability | A past booking keeps its price and the names of the people involved | [Records with bookings are hidden](06-data-model.md#66-what-deletion-does), not removed |
| Correct times | Opening hours follow the time zone of the business, including when the clocks change | Times of day are converted to instants when the times are computed |
| Exact amounts | Prices never suffer from rounding | Integers in the smallest unit of the currency |
| Single definition | A validation rule or an error code is written once | [`@bookie/kit`](04-architecture.md#43-the-shared-packages) |

---

[← Chapter 1](01-overview.md) · [Contents](../README.md) · [Chapter 3 →](03-technology-stack.md)
