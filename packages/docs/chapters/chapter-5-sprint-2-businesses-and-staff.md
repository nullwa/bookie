# Chapter 5: Sprint 2, Businesses and staff

## Introduction

This sprint introduces the business, the unit that owns everything else, and the people who work there.

**Goal:** *owners create their businesses and their teams, each separated from the others.*

## 5.1 Sprint backlog

| Story | Work |
| --- | --- |
| US-06 | Creation of a business, its public address, time zone and currency |
| US-07 | Accounts of managers and staff: creation, role, password, deactivation, deletion |
| US-08 | Plans, and the number of businesses each allows |
| US-09 | Checks that a user belongs to a business |

## 5.2 Analysis

```mermaid
flowchart LR
    owner([Owner])
    manager([Manager])
    staff([Staff])
    admin([Administrator])
    subgraph Businesses
        a((Create a business))
        b((Change its profile))
        c((Create staff accounts))
        d((Create managers, change roles))
        e((Deactivate or delete an account))
        f((See the team))
        g((Change an owner's plan))
    end
    owner --> a
    owner --> b
    owner --> d
    owner --> e
    manager --> c
    staff --> f
    admin --> g
    owner -. inherits .-> manager
    manager -. inherits .-> staff
```

*Figure 5.1. Use cases of Sprint 2.*

**Description of "Create a staff account"**

| | |
| --- | --- |
| Actors | Owner, manager |
| Precondition | They belong to the business |
| Main scenario | 1. They choose a username, a name, a password and a role. 2. The system builds the address `<username>@<business>.bookie`. 3. It creates the account and its place in the business. 4. The person signs in at once |
| Username already used in this business | `EMAIL_ALREADY_USED` |
| Manager creating a manager | `FORBIDDEN` |
| Business of someone else | `NOT_FOUND` |

## 5.3 Design

### 5.3.1 Accounts that belong to the business

Inviting employees by email was not retained. Many small teams do not use a professional address, and an account tied to a personal one is hard to take back when someone leaves. The business creates the accounts instead, and controls them.

The consequence is that these addresses receive nothing: a forgotten password is replaced by the owner or a manager, and emails about bookings go to the owner.

### 5.3.2 Rights

Two levels are combined. A **role** gives abilities, such as `staff:mod`, checked before the request reaches the service. The service then checks that the user **belongs to the business**. Neither is enough alone.

### 5.3.3 Limit of a plan

A standard owner has one business. Two creations sent at the same moment could both see zero and both succeed. The creation therefore locks the owner's row while it counts:

```mermaid
sequenceDiagram
    participant R1 as Request 1
    participant R2 as Request 2
    participant DB as PostgreSQL

    R1->>DB: Lock the owner
    R2->>DB: Lock the owner (waits)
    R1->>DB: Count: 0, so create
    R1->>DB: Commit
    DB-->>R2: Lock obtained
    R2->>DB: Count: 1, the limit
    R2-->>R2: BUSINESS_LIMIT_REACHED
```

*Figure 5.2. Two businesses created at the same time.*

## 5.4 Implementation

> *[Figure 5.3. Screenshot: creating a business from the documentation page.]*

## 5.5 Tests

| Tested | Expected result |
| --- | --- |
| Second business on the standard plan, both sent at once | One is created |
| Several businesses on the enterprise plan, then a downgrade | All are kept |
| Manager changing a manager's account | Refused |
| Owner of one business reading another | Answers as if it did not exist |
| Role changed | Applies to the person's next request |
| Account deactivated | Signed out at once |

## 5.6 Review and retrospective

> *[To complete.]*

## Conclusion

Businesses exist, with a team and clear rights. The next sprint describes what they offer.

---

[← Chapter 4](chapter-4-sprint-1-authentication.md) · [Contents](../README.md) · [Chapter 6 →](chapter-6-sprint-3-services-and-availability.md)
