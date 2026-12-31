# Chapter 12: Status and roadmap

This chapter states what remains to be built, as of 31 December 2026. The API covers the whole journey of a booking, but nobody can use Bookie yet without a dashboard.

## 12.1 Before launch

| Work | Content |
| --- | --- |
| Public website | Its home page is in `apps/www`. To decide: the benefits of the Pro plan, and the addresses of sign-up, sign-in, contact, privacy and terms. The page shows a customiser whose colours, layouts and name styles the API does not store yet |
| Dashboard | Not started. To build: accounts, browsing and booking for customers, calendar and management for businesses, administration. It reuses `@bookie/kit` |
| Database migrations | Creation and update of the production tables. Production refuses synchronization |
| Hosting | Deployment, backups of the database and pictures, error alerts |
| Continuous integration | Types, lint and tests on each push |

## 12.2 Decided features

| Feature | What is decided | What is open |
| --- | --- | --- |
| Payments | ClicToPay or another provider in Tunisia, Stripe elsewhere, behind one interface | When to charge, deposits, refunds and late fees |
| SMS | For customers. The provider must offer a free sandbox | The provider |
| Push notifications | They need the web application first | Scope |
| Automatic assignment | A smarter choice of person for open bookings | The criteria |

Refunds can rely on what bookings already record: who cancelled, when, and the notice that applied.

## 12.3 Possible features

These gaps were identified while reviewing the product. None is planned.

| Feature | Today |
| --- | --- |
| Paid plans | An administrator sets the plan, without price or end date |
| Business categories | Businesses are found by search only |
| Several services in one booking | Each service is a separate booking |
| Group sessions | One booking takes a whole person or resource |
| Repeating bookings | Only blocked times repeat |
| Waiting list | Nobody is told when a time becomes free |
| Reviews | Not available |
| Statistics | Prices, attendance and cancellations are recorded, but not summarized |
| Change of email address | Not possible |
| Two-factor authentication, audit log | Not available |

---

[← Chapter 11](11-quality.md) · [Contents](../README.md) · [Annex A →](../annexes/a-getting-started.md)
