# Bookie documentation

Bookie is a multi-tenant scheduling platform for service businesses. This documentation describes the product, its design and its API, as of 30 December 2026.

The API is built and tested. The web application is set up but has no pages yet, and payments and deployment are not built; the [roadmap](chapters/12-status-and-roadmap.md) states what remains.

## Where to start

| To | Read |
| --- | --- |
| Understand the product | [Overview](chapters/01-overview.md), then [Requirements](chapters/02-requirements.md) |
| Run the project | [Getting started](annexes/a-getting-started.md) |
| Work on the code | [Architecture](chapters/04-architecture.md), then [Design decisions](chapters/05-design-decisions.md) |
| Build the web application | [Accounts and access](chapters/07-accounts-and-access.md), [Availability and bookings](chapters/09-availability-and-bookings.md) and the [API reference](annexes/c-api-reference.md) |

## Chapters

| | Chapter | Content |
| --: | --- | --- |
| 1 | [Product overview](chapters/01-overview.md) | The product, its positioning and its state |
| 2 | [Requirements](chapters/02-requirements.md) | Actors, functional and quality requirements, each with its state |
| 3 | [Technology stack](chapters/03-technology-stack.md) | Every technology, its version, its role and why it is used |
| 4 | [Architecture](chapters/04-architecture.md) | Repository, modules, processing of a request, conventions |
| 5 | [Design decisions](chapters/05-design-decisions.md) | The 28 decisions behind the design, and what they replaced |
| 6 | [Data model](chapters/06-data-model.md) | Tables, columns, constraints and deletion |
| 7 | [Accounts and access](chapters/07-accounts-and-access.md) | Roles, sign-in, sessions, passwords, Google |
| 8 | [Businesses](chapters/08-businesses.md) | Plans, staff, services, resources, customers, pictures |
| 9 | [Availability and bookings](chapters/09-availability-and-bookings.md) | Opening hours, free times, bookings and their rules |
| 10 | [Emails and scheduled tasks](chapters/10-emails-and-tasks.md) | What is sent and what runs on its own, and when |
| 11 | [Quality](chapters/11-quality.md) | Tests, results and known limits |
| 12 | [Status and roadmap](chapters/12-status-and-roadmap.md) | What remains before launch and after |

## Annexes

| | Annex | Content |
| --: | --- | --- |
| A | [Getting started](annexes/a-getting-started.md) | Installation, seeded accounts, scripts, tests, debugging |
| B | [Configuration](annexes/b-configuration.md) | Environment variables and production checklist |
| C | [API reference](annexes/c-api-reference.md) | Every route, who may call it, and the error codes |
| D | [Glossary](annexes/d-glossary.md) | The terms used in this documentation |

## Keeping it up to date

A change to the code comes with a change to the chapter that describes it. A change of direction also updates the [design decisions](chapters/05-design-decisions.md), and records what it replaces.
