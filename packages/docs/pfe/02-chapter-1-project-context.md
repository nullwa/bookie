# Chapter 1 — Project context

## Introduction

This chapter places the project in its context. It first presents the host organization, then states the problem Bookie addresses, studies the solutions that already exist and their limits, and describes the proposed solution. It ends with the working methodology adopted to carry out the project.

## 1.1 Host organization

> *[To complete: name of the host organization, its activity, its size, its main products or clients, and the team in which the project was carried out. Add its organization chart as Figure 1.1 if relevant.]*

## 1.2 Problem statement

Service businesses — salons, beauty institutes, barbers, laser centres, physiotherapists, coaches, consultants — share the same way of working: their revenue depends on appointments, and each appointment occupies a person, a room or a piece of equipment for a given time. Most of them manage these appointments with:

- **the phone**, which interrupts the staff while they serve other clients and is only reachable during opening hours;
- **messaging applications**, in which requests, changes and cancellations are scattered across conversations;
- **a paper or shared agenda**, which does not prevent two employees from giving the same time slot to two clients.

These practices cause recurring problems:

| Problem | Consequence |
|---|---|
| Double bookings | Two clients arrive for the same slot; one leaves dissatisfied. |
| No-shows and late cancellations | The slot is lost and cannot be resold. |
| No visibility for clients | Clients must call to learn what is available, often outside opening hours. |
| Administrative load | Time spent answering, rescheduling and reminding instead of serving. |
| No consolidated view | The owner cannot measure activity, revenue or staff occupancy. |
| No online payment | Deposits cannot be collected, which encourages no-shows. |

The question this project answers is therefore: **how can a service business offer reliable online booking to its clients, while managing its staff, services, schedule and revenue from a single tool, with its data isolated from that of other businesses?**

## 1.3 Study of existing solutions

### 1.3.1 Solutions studied

Several products address appointment booking. We studied five representative ones:

| Solution | Positioning |
|---|---|
| **Calendly** | Scheduling of meetings for individuals and teams, based on the availability of their calendars. |
| **Fresha** | Booking and management platform for salons and spas, combined with a consumer marketplace. |
| **Booksy** | Booking application for beauty and wellness professionals, with a consumer application. |
| **Planity** | Booking platform for beauty and wellness businesses, mainly in the French market. |
| **SimplyBook.me** | Configurable online booking system for many kinds of service businesses. |

> *Note: the features and prices of these products change frequently. The comparison below reflects our study at the time of writing and should be checked against their current offers.*

### 1.3.2 Comparison

| Criterion | Calendly | Fresha | Booksy | Planity | SimplyBook.me | **Bookie** |
|---|:---:|:---:|:---:|:---:|:---:|:---:|
| Booking of services with a duration and a price | Partial | ✓ | ✓ | ✓ | ✓ | ✓ |
| Management of staff and of their availability | Partial | ✓ | ✓ | ✓ | ✓ | ✓ |
| Resources other than staff (rooms, equipment) | ✗ | Partial | Partial | Partial | ✓ | ✓ |
| Automatic assignment of an employee | Partial | ✓ | ✓ | ✓ | ✓ | ✓ |
| Online payment | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Local Tunisian payment (ClicToPay) | ✗ | ✗ | ✗ | ✗ | ✗ | ✓ |
| Pricing adapted to the local market | ✗ | — | — | — | ✗ | ✓ |
| Interface and support adapted to the local market | ✗ | ✗ | ✗ | ✗ | Partial | ✓ |

### 1.3.3 Critique of the existing solutions

The studied solutions are mature, but they share limits for the businesses targeted by this project:

- **Payment**: none of them integrates the local card payment infrastructure, which prevents Tunisian businesses from collecting deposits or payments in local currency.
- **Pricing**: subscriptions or commissions are designed for European or North American markets and are expensive relative to local revenue.
- **Genericity**: meeting schedulers such as Calendly do not model services, resources or staff; vertical platforms such as Booksy or Planity are tailored to beauty and wellness and fit other professions less well.
- **Dependence**: some platforms place the business inside a consumer marketplace where competitors are shown next to it.

## 1.4 Proposed solution

We propose **Bookie**, a multi-tenant SaaS platform for appointment booking and business management, built around three interfaces:

1. a **client booking interface**, where clients browse a business's services, see real availability, book, reschedule or cancel, and pay online;
2. a **business dashboard**, optimized for mobile devices, where owners and staff manage the business profile, services, resources, staff, opening hours, bookings and clients, and follow their revenue;
3. an **administration back-office**, where the platform administrator supervises the businesses, the subscription plans and the platform's operation.

Its distinguishing features are:

- **strict isolation** of each business's data (multi-tenancy);
- a **booking engine** that prevents double bookings, including under concurrent requests, by temporarily locking a slot while the client pays;
- **generic resources**: staff, rooms, equipment or tables, so that the platform fits any service business;
- **automatic assignment** of an available employee when the client has no preference;
- **local and international payment** through ClicToPay and Stripe, behind a common interface;
- **confirmations and reminders** to reduce no-shows, with configurable cancellation policies.

## 1.5 Working methodology

### 1.5.1 Choice of the methodology

The requirements of a SaaS product evolve as it is confronted with its users; the project also had to deliver usable increments regularly to the supervisors. We therefore chose an **agile** approach, and more precisely **Scrum**, rather than a sequential (waterfall) model in which the whole specification is fixed before any development.

| Criterion | Waterfall | Scrum |
|---|---|---|
| Changing requirements | Costly | Expected and absorbed at each sprint |
| Visibility of progress | At the end of each phase | At the end of each sprint, through a working increment |
| Risk detection | Late | Early |
| Fit for a small team | Heavy documentation | Light, iterative |

### 1.5.2 Scrum roles

| Role | Held by | Responsibility |
|---|---|---|
| Product Owner | [Professional supervisor] | Defines and prioritizes the product backlog, accepts the increments. |
| Scrum Master | [Student full name] | Ensures the process is followed and removes impediments. |
| Development team | [Student full name] | Designs, develops and tests the increments. |

### 1.5.3 Scrum events and artifacts

- **Sprints** of two to three weeks, each producing a working, tested increment.
- **Sprint planning** at the start of each sprint, selecting user stories from the product backlog.
- **Daily follow-up** of progress and impediments.
- **Sprint review** with the supervisors, demonstrating the increment.
- **Sprint retrospective**, identifying improvements for the next sprint.
- **Artifacts**: the product backlog and the sprint backlogs, managed in YouTrack; the increment, versioned on GitHub.

### 1.5.4 Modeling language

The design is expressed in **UML**: use case diagrams for the requirements, class diagrams for the domain model, sequence diagrams for the interactions and state diagrams for the life cycles of reservations, bookings and payments.

## Conclusion

This chapter presented the context of the project, the problem it addresses and the limits of the existing solutions, which led to the proposal of Bookie. It also justified the choice of Scrum. The next chapter specifies the requirements of the platform.

---

[← Previous: General introduction](01-general-introduction.md) · [Contents](README.md) · [Next: Chapter 2 — Requirements →](03-chapter-2-requirements.md)
