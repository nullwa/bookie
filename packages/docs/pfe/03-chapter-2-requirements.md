# Chapter 2 — Requirements analysis and specification

## Introduction

This chapter specifies what the platform must do. It identifies the actors, lists the functional and non-functional requirements, models them as use cases, and organizes them into a product backlog and a release plan. It builds on the [Functional Specification](../knowledge-base/01-functional-specification.md) of the knowledge base.

## 2.1 Identification of the actors

An actor is a role played by an external entity — a person or another system — that interacts directly with the platform.

| Actor | Type | Description |
|---|---|---|
| **Guest** | Primary | Unauthenticated visitor: browses businesses and services, signs up or signs in. |
| **Client** | Primary | Person who books services; any registered user can act as a client. |
| **Business staff** | Primary | Employee of one business (business role `staff`): sees and manages their own appointments. |
| **Business manager** | Primary | Staff member with the business role `manager`: manages the schedule, bookings and catalog. |
| **Business owner** | Primary | Staff member with the business role `owner`: manages the whole business, its team and its settings. |
| **Administrator** | Primary | Platform operator (platform role `admin`): supervises the businesses, the plans and the platform. |
| **Payment provider** | Secondary | ClicToPay or Stripe: processes card payments and notifies their outcome. |
| **Email service** | Secondary | Delivers confirmations, reminders and account emails. |
| **Google** | Secondary | Identity provider for sign-in with a Google account. |
| **Scheduler** | Secondary | Internal clock that triggers time-based tasks: expiry of locks, reminders. |

The business roles are cumulative: a manager can do everything a staff member can, and an owner everything a manager can.

## 2.2 Functional requirements

### 2.2.1 Guest and client

| ID | Requirement |
|---|---|
| FR-01 | Create an account with an email and a password, or with a Google account. |
| FR-02 | Sign in, stay signed in, sign out; recover a forgotten password. |
| FR-03 | Verify the email address. |
| FR-04 | Browse businesses, their services, prices and durations. |
| FR-05 | Consult the availability of a service on a given date, optionally with a chosen employee. |
| FR-06 | Reserve a slot, which is held for a limited time. |
| FR-07 | Confirm the reservation by paying online, or without payment when the business allows it. |
| FR-08 | Receive a confirmation and a reminder before the appointment. |
| FR-09 | Reschedule or cancel a booking according to the business's cancellation policy. |
| FR-10 | Consult the history of bookings and payments. |

### 2.2.2 Business staff, manager and owner

| ID | Requirement | Minimum business role |
|---|---|---|
| FR-11 | Create a business and become its owner. | — (any user) |
| FR-12 | Manage the business profile: name, address, phone, tax identifier, timezone, logo. | owner |
| FR-13 | Invite employees, set their business role, deactivate them. | owner |
| FR-14 | Manage services: name, description, duration, price, active or not. | manager |
| FR-15 | Manage resources (staff, rooms, equipment) and the services each can deliver. | manager |
| FR-16 | Define opening hours and availability per resource, and exceptions (holidays, absences). | manager |
| FR-17 | Configure booking rules: cancellation window, refund policy, payment required or not, automatic assignment. | owner |
| FR-18 | View and manage all the business's bookings: confirm, reschedule, cancel, mark as checked in, completed or no-show. | manager |
| FR-19 | View one's own appointments. | staff |
| FR-20 | Create a booking on behalf of a client (phone or walk-in). | staff |
| FR-21 | View the clients of the business and their booking history. | manager |
| FR-22 | Follow activity and revenue statistics. | owner |

### 2.2.3 Administrator

| ID | Requirement |
|---|---|
| FR-23 | List, search, activate and deactivate businesses. |
| FR-24 | List, search, activate and deactivate user accounts. |
| FR-25 | Manage subscription plans (FREE, STANDARD, PREMIUM) and their limits. |
| FR-26 | Follow platform-wide indicators: businesses, users, bookings, payments. |

### 2.2.4 Access control

| ID | Requirement |
|---|---|
| FR-27 | Every action other than public browsing requires authentication. |
| FR-28 | Each action is restricted to the platform role or business role that needs it. |
| FR-29 | A business member never accesses the data of another business. |

## 2.3 Non-functional requirements

| ID | Category | Requirement |
|---|---|---|
| NFR-01 | Security | Passwords are hashed (argon2id); sessions use `HttpOnly` cookies; the OWASP Top 10 risks are addressed. |
| NFR-02 | Security | Each business's data is isolated; every query on business data is scoped to the business. |
| NFR-03 | Reliability | Two bookings can never occupy the same resource at the same time, even under concurrent requests. |
| NFR-04 | Reliability | A reservation that is not confirmed in time is released automatically. |
| NFR-05 | Performance | Availability is computed in under 300 ms for a day; API responses under 500 ms at the 95th percentile. |
| NFR-06 | Usability | The dashboard and the booking pages are usable on a phone; a booking takes no more than four steps. |
| NFR-07 | Maintainability | The code is modular, typed end to end and documented; request and response shapes are shared between the API and the web application. |
| NFR-08 | Testability | Every use case is covered by automated end-to-end tests against a dedicated database. |
| NFR-09 | Portability | The platform runs on any host offering a JavaScript runtime and PostgreSQL. |
| NFR-10 | Localization | Dates are stored in UTC and shown in the business's timezone; amounts carry their currency. |

## 2.4 Use case modeling

### 2.4.1 Global use case diagram

```mermaid
flowchart LR
    guest([Guest])
    client([Client])
    staff([Business staff])
    manager([Business manager])
    owner([Business owner])
    admin([Administrator])
    pay([Payment provider])
    mail([Email service])

    subgraph Bookie
        uc1((Authenticate))
        uc2((Browse businesses and services))
        uc3((Consult availability))
        uc4((Book and pay))
        uc5((Manage own bookings))
        uc6((View own appointments))
        uc7((Manage bookings))
        uc8((Manage catalog and resources))
        uc9((Manage availability))
        uc10((Manage business and team))
        uc11((View statistics))
        uc12((Manage platform))
    end

    guest --> uc1
    guest --> uc2
    guest --> uc3
    client --> uc4
    client --> uc5
    staff --> uc6
    manager --> uc7
    manager --> uc8
    manager --> uc9
    owner --> uc10
    owner --> uc11
    admin --> uc12
    uc4 --- pay
    uc4 --- mail

    client -. inherits .-> guest
    manager -. inherits .-> staff
    owner -. inherits .-> manager
```

*Figure 2.1 — Global use case diagram.*

### 2.4.2 Main use cases

The main use cases are described in detail in the [System Design & Architecture](../knowledge-base/02-system-design-and-architecture.md#1-use-case) page of the knowledge base:

| ID | Use case | Primary actor | Sprint |
|---|---|---|---|
| UC-01 | Consult availability | Client | [Sprint 4](08-sprint-4-booking-engine.md) |
| UC-02 | Create reservation | Client | [Sprint 4](08-sprint-4-booking-engine.md) |
| UC-03 | Confirm booking | Client | [Sprint 5](09-sprint-5-payments-and-notifications.md) |
| UC-04 | Manage resources and availability | Business manager | [Sprint 3](07-sprint-3-catalog-and-availability.md) |
| UC-05 | Monitor and manage bookings | Business manager | [Sprint 4](08-sprint-4-booking-engine.md) |
| UC-06 | Manage platform configuration | Administrator | [Sprint 6](10-sprint-6-dashboards-and-administration.md) |

The authentication use cases (UC-AUTH-01 to UC-AUTH-08) are specified in the [Authentication & Access Control specification](../knowledge-base/03-authentication-system.md#5-use-cases).

Each sprint chapter refines the use cases it implements with a detailed description and a sequence diagram.

## 2.5 Product backlog

The product backlog lists the user stories, grouped into epics. Priority follows the MoSCoW scale (**M**ust, **S**hould, **C**ould); the estimate is in story points (Fibonacci scale).

| ID | Epic | User story | Priority | Points | Sprint |
|---|---|---|:---:|:---:|:---:|
| US-01 | Foundations | As a developer, I want a monorepo with a typed API, a shared package and a database, so that features can be built on a stable base. | M | 8 | 1 |
| US-02 | Foundations | As a developer, I want uniform responses, errors and validation, so that the web application handles every case the same way. | M | 5 | 1 |
| US-03 | Authentication | As a guest, I want to create an account, so that I can book services. | M | 5 | 1 |
| US-04 | Authentication | As a user, I want to sign in and stay signed in, so that I don't re-enter my password at every visit. | M | 8 | 1 |
| US-05 | Authentication | As a user, I want to verify my email and recover my password, so that my account is secure and recoverable. | M | 5 | 1 |
| US-06 | Authentication | As a user, I want to sign in with Google, so that I don't need another password. | S | 5 | 1 |
| US-07 | Businesses | As a user, I want to create my business, so that I can offer my services on Bookie. | M | 3 | 2 |
| US-08 | Businesses | As an owner, I want to manage my business profile and settings, so that clients see accurate information. | M | 3 | 2 |
| US-09 | Businesses | As an owner, I want to invite employees and set their role, so that they can work in Bookie. | M | 8 | 2 |
| US-10 | Businesses | As a business member, I want my access limited to my business, so that our data stays private. | M | 5 | 2 |
| US-11 | Catalog | As a manager, I want to manage the services we offer, with their duration and price. | M | 5 | 3 |
| US-12 | Catalog | As a manager, I want to manage our resources and the services each can deliver. | M | 5 | 3 |
| US-13 | Availability | As a manager, I want to define opening hours and each resource's availability. | M | 8 | 3 |
| US-14 | Availability | As a manager, I want to record holidays and absences, so that nobody books them. | S | 3 | 3 |
| US-15 | Catalog | As a guest, I want to browse a business's services, so that I can choose what to book. | M | 3 | 3 |
| US-16 | Booking | As a client, I want to see the available times for a service, so that I can choose one. | M | 13 | 4 |
| US-17 | Booking | As a client, I want my chosen time held while I confirm, so that nobody takes it meanwhile. | M | 8 | 4 |
| US-18 | Booking | As a client, I want an employee assigned automatically when I have no preference. | S | 5 | 4 |
| US-19 | Booking | As a client, I want to reschedule or cancel a booking within the business's policy. | M | 5 | 4 |
| US-20 | Booking | As a manager, I want to see and manage all bookings in a calendar. | M | 8 | 4 |
| US-21 | Booking | As a staff member, I want to create a booking for a client who calls or walks in. | S | 3 | 4 |
| US-22 | Booking | As a staff member, I want to mark a booking as checked in, completed or no-show. | M | 2 | 4 |
| US-23 | Payments | As a client, I want to pay online with a local card (ClicToPay). | M | 8 | 5 |
| US-24 | Payments | As a client, I want to pay online with an international card (Stripe). | S | 5 | 5 |
| US-25 | Payments | As a client, I want to be refunded according to the cancellation policy. | S | 5 | 5 |
| US-26 | Payments | As a client, I want an invoice for each payment. | C | 3 | 5 |
| US-27 | Notifications | As a client, I want a confirmation and a reminder by email, so that I don't forget my appointment. | M | 5 | 5 |
| US-28 | Notifications | As a business member, I want to be notified of new and cancelled bookings. | S | 3 | 5 |
| US-29 | Statistics | As an owner, I want to see bookings, revenue, no-show rate and top services over a period. | M | 8 | 6 |
| US-30 | Clients | As a manager, I want to see our clients and their history. | S | 3 | 6 |
| US-31 | Administration | As an administrator, I want to supervise businesses and users, and deactivate them if needed. | M | 5 | 6 |
| US-32 | Administration | As an administrator, I want to manage subscription plans and their limits. | S | 5 | 6 |
| US-33 | Administration | As an administrator, I want platform-wide indicators. | C | 3 | 6 |

## 2.6 Release planning

The project is divided into six sprints, grouped into three releases.

| Release | Sprint | Goal | Duration | User stories |
|---|---|---|---|---|
| **R1 — Accounts and businesses** | [Sprint 1](05-sprint-1-authentication.md) | A secure platform on which users can sign up and sign in | 3 weeks | US-01 to US-06 |
| | [Sprint 2](06-sprint-2-businesses-and-staff.md) | Businesses with their team, isolated from each other | 2 weeks | US-07 to US-10 |
| **R2 — Booking (MVP)** | [Sprint 3](07-sprint-3-catalog-and-availability.md) | Businesses describe what they offer and when | 3 weeks | US-11 to US-15 |
| | [Sprint 4](08-sprint-4-booking-engine.md) | Clients book without any risk of double booking | 3 weeks | US-16 to US-22 |
| **R3 — Complete product** | [Sprint 5](09-sprint-5-payments-and-notifications.md) | Online payment, confirmations and reminders | 3 weeks | US-23 to US-28 |
| | [Sprint 6](10-sprint-6-dashboards-and-administration.md) | Statistics for owners, back-office for the administrator | 2 weeks | US-29 to US-33 |

*Total: 16 weeks.*

## Conclusion

This chapter identified the actors of the platform and specified its functional and non-functional requirements, modeled as use cases and organized into a prioritized product backlog over six sprints. The next chapter presents the architecture and the design that will support them.

---

[← Previous: Chapter 1 — Project context](02-chapter-1-project-context.md) · [Contents](README.md) · [Next: Chapter 3 — Architecture and design →](04-chapter-3-architecture-and-design.md)
