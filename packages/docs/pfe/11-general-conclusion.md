# General conclusion and perspectives

## Summary of the work

This project set out to give service businesses a reliable way to take bookings online and to manage their activity from a single tool. The study of existing solutions showed that, while mature products exist, none combined genericity across professions, pricing adapted to the local market and local online payment.

To answer this need, we designed and developed **Bookie**, a multi-tenant SaaS platform. Following the Scrum methodology over six sprints, we delivered:

- **secure accounts and sessions**, with rotating tokens in `HttpOnly` cookies, email verification, password recovery and sign-in with Google;
- **isolated businesses** with their team and business roles, each business's data protected from the others;
- a **catalog and scheduling** model generic enough for any service business: services, typed resources, weekly availability and exceptions;
- a **booking engine** that computes availability, holds a slot while the client confirms, and guarantees at the database level that no resource is ever double-booked;
- **online payment** through ClicToPay and Stripe behind a common interface, with refunds that apply each business's policy, and **notifications** that reduce no-shows;
- **statistics** for business owners and a **back-office** for the platform administrator.

Throughout the project, a shared package of types and validation schemas kept the API and the web application consistent, and automated end-to-end tests verified each use case.

## Personal contribution

> *[To complete: what the project brought you technically (architecture of a SaaS platform, NestJS, PostgreSQL, concurrency, payment integration, security) and professionally (agile work, communication with the supervisors, autonomy).]*

## Difficulties encountered

> *[To complete. Examples: guaranteeing the absence of double bookings under concurrency; handling time zones and daylight saving changes; integrating two payment providers with different flows; designing tenant isolation that cannot be bypassed by mistake.]*

## Perspectives

Several evolutions would extend the platform:

| Perspective | Description |
|---|---|
| Mobile applications | Native applications for clients and staff, with push notifications, reusing the API and `@bookie/kit`. |
| SMS and WhatsApp reminders | Channels with higher read rates than email for reminders. |
| Fine-grained permissions | Abilities in the form `resource:action` for businesses needing finer control than three business roles. |
| Waiting lists | Offer a released slot automatically to clients waiting for it. |
| Marketplace | A public directory of businesses with search by service, place and availability. |
| Multi-language interface | Arabic, French and English, with right-to-left layout. |
| Scalability | Shared rate-limit and cache storage (Redis), a job queue for notifications, materialized statistics when volumes grow. |
| Calendar synchronization | Export of staff schedules to Google Calendar and Outlook. |

---

[← Previous: Chapter 9 — Sprint 6](10-sprint-6-dashboards-and-administration.md) · [Contents](README.md) · [Next: References →](12-references.md)
