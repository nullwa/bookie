# Chapter 8: Sprint 5, Notifications, public pages and administration

## Introduction

The last sprint adds what makes the booking engine usable every day: emails, pages to discover businesses, customers, and administration.

**Goal:** *everyone is informed at the right time, and the platform can be administered.*

## 8.1 Sprint backlog

| Story | Work |
| --- | --- |
| US-21 | Emails to customers: received, confirmed, changed, cancelled, reminder, not confirmed |
| US-22 | Grouped reminder to owners of the bookings to confirm |
| US-23 | List and search of businesses, and their public page |
| US-24 | Upload of avatars, logos and photos |
| US-25 | Customers of a business, with their visits and no-shows; blocking |
| US-26 | Search and deactivation of accounts, plans; pausing a business |

## 8.2 Analysis

```mermaid
flowchart LR
    visitor([Visitor])
    client([Client])
    manager([Manager])
    owner([Owner])
    admin([Administrator])
    clock([Scheduler])
    mail([Email server])
    subgraph Services around bookings
        a((Browse businesses))
        b((Be told about a booking))
        c((Be reminded to confirm))
        d((See and block customers))
        e((Show pictures))
        f((Pause a business))
        g((Manage accounts))
    end
    visitor --> a
    client --> b
    owner --> c
    manager --> d
    owner --> e
    owner --> f
    admin --> g
    clock --> b
    clock --> c
    b --- mail
    c --- mail
```

*Figure 8.1. Use cases of Sprint 5.*

## 8.3 Design

### 8.3.1 Emails about a booking

| Moment | Email | To |
| --- | --- | --- |
| Booked, to be confirmed | Received | Customer |
| Confirmed | Confirmed | Customer |
| Moved or cancelled by the business | Changed, cancelled | Customer |
| 24 hours before | Reminder | Customer |
| 2 hours before, still pending | Not confirmed yet, with the phone number of the business | Customer |
| Daily, more often as the date approaches | List of the bookings to confirm | Owner |

The owner receives one list rather than an email per booking, which would soon be ignored.

### 8.3.2 Sending each email once

Several instances of the API may run the same task at the same time. Each one first claims the email with a conditional update, and only the instance that changed the row sends it.

```mermaid
sequenceDiagram
    participant I1 as Instance 1
    participant I2 as Instance 2
    participant DB as PostgreSQL

    I1->>DB: Mark as sent, if not already
    I2->>DB: Mark as sent, if not already
    DB-->>I1: 1 row changed
    DB-->>I2: 0 rows changed
    I1->>I1: Send the email
    I2->>I2: Do nothing
```

*Figure 8.2. Two instances and one email.*

The price of this choice is that an email whose sending fails is not tried again for a booking. The failure is written to the log.

### 8.3.3 Pictures

A file's name and declared type can be false, so the type is read from its first bytes. Files get random names. A nightly task removes those nothing uses.

### 8.3.4 Pausing a business

An owner can pause a business during a long closure. It disappears from the public pages and keeps its bookings. After 30 days it is deleted, following two emails, and never while customers are expected.

## 8.4 Implementation

> *[Figure 8.3. Screenshot of the confirmation email.]*
>
> *[Figure 8.4. Screenshot of the reminder sent to an owner.]*

## 8.5 Tests

| Tested | Expected result |
| --- | --- |
| Reminder task run several times | One email |
| Booking made less than 24 hours ahead | No redundant reminder |
| Placeholder customer | No email until they have an account |
| Public page of a business | No private information |
| File that is not a picture, or too large | Refused |
| Eleventh photo, even sent at the same time as others | Refused |
| Business paused for 30 days with a booking to come | Kept until it is over |

## 8.6 Review and retrospective

> *[To complete.]*

## Conclusion

The server side covers the whole journey, from discovering a business to the visit. The next chapter evaluates it.

---

[← Chapter 7](chapter-7-sprint-4-booking-engine.md) · [Contents](../README.md) · [Chapter 9 →](chapter-9-validation-and-remaining-work.md)
