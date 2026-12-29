# Chapter 1: Project context

## Introduction

This chapter presents the host organization, states the problem, studies existing solutions, describes the proposed solution, and ends with the working methodology.

## 1.1 Host organization

> *[To complete: name, activity, size, main products or clients, and the team in which the project was carried out.]*

## 1.2 Problem statement

Salons, barbers, spas, studios and restaurants work in a similar way: their revenue depends on appointments, and each one occupies a person, a room or a table for a given time. Many manage them with:

- **the phone**, which interrupts the staff and only works during opening hours;
- **messaging applications**, where requests and changes are scattered across conversations;
- **a paper or shared agenda**, which does not stop two employees from giving the same time to two customers.

| Problem | Consequence |
| --- | --- |
| Double bookings | Two customers arrive for the same time; one leaves dissatisfied |
| No-shows and late cancellations | The time is lost |
| Nothing visible to customers | They must call to learn what is free |
| Administrative load | Time spent answering, moving and reminding |
| Unplanned absences | Nobody knows which appointments are affected |

The question this project answers is: **how can a service business offer reliable online booking, while managing its staff, services and schedule in one place, with its data separated from that of other businesses?**

## 1.3 Existing solutions

Five products were considered:

| Solution | Positioning |
| --- | --- |
| **Calendly** | Scheduling of meetings, based on the calendars of individuals and teams |
| **Fresha** | Booking and management for salons and spas, with a consumer marketplace |
| **Booksy** | Booking application for beauty and wellness professionals |
| **Planity** | Booking platform for beauty and wellness, mainly on the French market |
| **SimplyBook.me** | Configurable booking system for many kinds of services |

> *[To verify before submission: these products change often. Check each statement below against their current offers, and cite the pages consulted with their date.]*

Compared with the need described above, they raise four questions:

- **Genericity.** A meeting scheduler does not describe a restaurant's tables, and a platform made for salons fits other professions less well.
- **Local market.** Prices and payment methods are mostly designed for Europe and North America.
- **Dependence.** A marketplace shows a business next to its competitors.
- **Mixed needs.** Some services need a person, some a room or a table, and some both at once.

## 1.4 Proposed solution

**Bookie** is a multi-tenant platform with these distinguishing features:

- **one model for different professions**: a service takes a person, a resource (table, room, court), or both;
- **reliable booking**: a double booking is impossible, by construction of the database;
- **booking without choosing a person**: the platform keeps someone's time free until the team decides who takes the appointment;
- **no silent cancellation**: when the schedule changes, the affected bookings are shown to the business, which decides;
- **customers who call**: the staff book for them by phone number, and they find these bookings the day they create an account;
- **emails** to confirm, remind and warn.

The project covers the server side. Three interfaces are planned to use it: booking pages for customers, a dashboard for businesses, and a back-office for the administrators.

## 1.5 Working methodology

The requirements of such a product change as it takes shape. An iterative approach was therefore preferred to a sequential one, and more precisely **Scrum**.

| Criterion | Waterfall | Scrum |
| --- | --- | --- |
| Changing requirements | Costly | Expected at each sprint |
| Visibility of progress | At the end of each phase | A working increment at each sprint |
| Detection of risks | Late | Early |

| Role | Held by |
| --- | --- |
| Product Owner | [Professional supervisor] |
| Scrum Master | [To complete] |
| Development team | [Student full name] *[and other members, if any]* |

> *[To complete: how the sprints were really organized, their dates, the meetings held and the tools used to follow the backlog.]*

The design is expressed in **UML**: use case, class, sequence and state diagrams.

## Conclusion

This chapter presented the problem, the existing solutions and the choice of Scrum. The next one specifies what the platform must do.

---

[← General introduction](../general-introduction.md) · [Contents](../README.md) · [Chapter 2 →](chapter-2-requirements.md)
