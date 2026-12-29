# Chapter 2: Requirements

## Introduction

This chapter identifies the actors, lists the requirements, models them as use cases, and organizes them into a product backlog. Each item states whether it is delivered.

## 2.1 Actors

| Actor | Description |
| --- | --- |
| **Visitor** | Browses businesses and free times without an account |
| **Client** | Books services, and manages their own bookings |
| **Staff** | Works for one business: sees and handles its bookings, blocks their own time |
| **Manager** | Also manages the staff, services, resources and calendar of that business |
| **Owner** | Also creates and configures businesses, and appoints managers |
| **Administrator** | Supervises accounts, plans and resource types |
| **Google** | Secondary actor: vouches for a user's identity |
| **Email server** | Secondary actor: delivers emails |
| **Scheduler** | Secondary actor: triggers time-based tasks |

Within a business, rights are cumulative: a manager can do what staff can, and an owner what a manager can.

## 2.2 Functional requirements

| Area | Requirement | State |
| --- | --- | :-: |
| **Accounts** | Register, sign in with a password or Google, and stay signed in | Delivered |
| | Verify an email address, recover and change a password | Delivered |
| | See the devices signed in, and sign them out | Delivered |
| | Change one's profile and picture, delete one's account | Delivered |
| **Businesses** | Create and configure one or several businesses, according to a plan | Delivered |
| | Present it with a logo and photos | Delivered |
| | Pause it, resume it | Delivered |
| | Create, deactivate and delete staff accounts | Delivered |
| **Offer** | Define services, with their duration, break, price and performers | Delivered |
| | Define resources, with their type and capacity | Delivered |
| | Define opening hours, nights included, and blocked times | Delivered |
| **Booking** | Browse businesses and see free times without an account | Delivered |
| | Book, move and cancel within the limits of the business | Delivered |
| | Confirm bookings, or have them confirmed automatically | Delivered |
| | Book for a customer who calls or walks in | Delivered |
| | Assign a booking made without choosing anyone | Delivered |
| | Record no-shows; list and block customers | Delivered |
| **Notifications** | Email customers and owners about bookings | Delivered |
| **Administration** | Search and deactivate accounts, change plans, manage resource types | Delivered |
| **Web** | Booking pages, business dashboard, back-office | Remaining |
| **Payments** | Pay online, locally and internationally; refunds and invoices | Remaining |
| **Statistics** | Follow bookings, revenue and no-shows | Remaining |

## 2.3 Non-functional requirements

| Category | Requirement |
| --- | --- |
| **Reliability** | The same person or resource never has two bookings at once, even under concurrent requests |
| **Isolation** | Nobody reads or changes the data of a business they do not belong to |
| **Security** | Passwords are hashed with argon2id, tokens are revocable, sign-in attempts are limited |
| **Privacy** | An answer never reveals whether an account exists; a deleted account keeps no personal data |
| **Correct times** | Opening hours follow the time zone of the business, on the days the clocks change too |
| **Maintainability** | The code is modular, typed and documented; validation schemas are written once |
| **Testability** | Every use case is covered by automated tests on a real database |

## 2.4 Use cases

```mermaid
flowchart LR
    visitor([Visitor])
    client([Client])
    staff([Staff])
    manager([Manager])
    owner([Owner])
    admin([Administrator])

    subgraph Bookie
        a((Create an account, sign in))
        b((Browse and see free times))
        c((Book))
        d((Move or cancel a booking))
        e((Handle the bookings of the business))
        f((Book for a customer))
        g((Block their own time))
        h((Manage services and resources))
        i((Manage hours and blocked times))
        j((Manage staff))
        k((Manage the business))
        l((Manage accounts and plans))
    end

    visitor --> a
    visitor --> b
    client --> c
    client --> d
    staff --> e
    staff --> f
    staff --> g
    manager --> h
    manager --> i
    manager --> j
    owner --> k
    admin --> l
    client -. inherits .-> visitor
    manager -. inherits .-> staff
    owner -. inherits .-> manager
```

*Figure 2.1. Global use case diagram.*

## 2.5 Product backlog

Priorities follow the MoSCoW scale: **M**ust, **S**hould, **C**ould.

| ID | User story | Priority | Sprint |
| --- | --- | :-: | :-: |
| US-01 | As a developer, I want a typed API with uniform answers, errors and validation, so that features rest on a stable base | M | 1 |
| US-02 | As a visitor, I want to create an account and sign in, so that I can book | M | 1 |
| US-03 | As a user, I want to stay signed in and control my devices, so that my account is convenient and safe | M | 1 |
| US-04 | As a user, I want to verify my address and recover my password | M | 1 |
| US-05 | As a user, I want to sign in with Google, so that I don't need another password | S | 1 |
| US-06 | As an owner, I want to create and configure my business | M | 2 |
| US-07 | As an owner, I want to create the accounts of my staff, with a role | M | 2 |
| US-08 | As an owner with an enterprise plan, I want several businesses | S | 2 |
| US-09 | As a member of a business, I want its data to stay private | M | 2 |
| US-10 | As a manager, I want to define our services and who performs them | M | 3 |
| US-11 | As a manager, I want to define our tables or rooms | S | 3 |
| US-12 | As a manager, I want to set our week and block times | M | 3 |
| US-13 | As a visitor, I want to see the free times of a service | M | 3 |
| US-14 | As a client, I want to book a time, and be sure nobody else gets it | M | 4 |
| US-15 | As a client, I want to book without choosing a person | S | 4 |
| US-16 | As a client, I want to move or cancel my booking | M | 4 |
| US-17 | As a staff member, I want to confirm, move and cancel bookings | M | 4 |
| US-18 | As a staff member, I want to book for a customer who calls or walks in | S | 4 |
| US-19 | As an owner, I want to set the limits of my clients' bookings | S | 4 |
| US-20 | As a staff member, I want to record who did not come | S | 4 |
| US-21 | As a client, I want to be told about my booking, and reminded of it | M | 5 |
| US-22 | As an owner, I want to be reminded of the bookings to confirm | S | 5 |
| US-23 | As a visitor, I want to browse businesses and their pages | M | 5 |
| US-24 | As an owner, I want to show a logo and photos | C | 5 |
| US-25 | As a manager, I want to see our customers, and block some | S | 5 |
| US-26 | As an administrator, I want to manage accounts and plans | M | 5 |
| US-27 | As a user, I want web pages to do all this | M | Remaining |
| US-28 | As a client, I want to pay online | S | Remaining |
| US-29 | As an owner, I want statistics about my activity | S | Remaining |

## 2.6 Sprints

| Sprint | Goal | Stories | Dates |
| --- | --- | --- | --- |
| [1](chapter-4-sprint-1-authentication.md) | Users can create an account and sign in safely | US-01 to US-05 | [dates] |
| [2](chapter-5-sprint-2-businesses-and-staff.md) | Owners create businesses and their teams | US-06 to US-09 | [dates] |
| [3](chapter-6-sprint-3-services-and-availability.md) | Businesses describe what they offer, and when | US-10 to US-13 | [dates] |
| [4](chapter-7-sprint-4-booking-engine.md) | Clients book, without double bookings | US-14 to US-20 | [dates] |
| [5](chapter-8-sprint-5-notifications-and-administration.md) | Everyone is informed; the platform is administered | US-21 to US-26 | [dates] |

## Conclusion

The requirements are specified and ordered. The next chapter presents the architecture that supports them.

---

[← Chapter 1](chapter-1-project-context.md) · [Contents](../README.md) · [Chapter 3 →](chapter-3-architecture-and-design.md)
