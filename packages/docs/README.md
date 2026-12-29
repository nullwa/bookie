<div align="center">

**[University / Institute name]**
**[Faculty / Department]**

&nbsp;

**End-of-Studies Project Report**
*(Projet de Fin d'Études, PFE)*

Submitted in partial fulfilment of the requirements for the degree of
**[Degree]**

&nbsp;

# Bookie

## Design and Development of a Multi-Tenant Platform for Appointment Booking

&nbsp;

Carried out by **[Student full name]**

Hosted by **[Host organization]**

&nbsp;

| Academic supervisor | Professional supervisor |
| :-: | :-: |
| [Name, title] | [Name, title] |

&nbsp;

Academic year **[20XX – 20XX]**

</div>

---

> **For the author.** Everything in `[square brackets]` is yours to complete: names, dates, screenshots, retrospectives and personal remarks. This note should be removed before submission.

## Table of contents

**Front matter**

- [Acknowledgements](front-matter/acknowledgements.md)
- [Abstract](front-matter/abstract.md)
- [Résumé](front-matter/resume.md)
- [List of figures](front-matter/list-of-figures.md)
- [List of acronyms](front-matter/list-of-acronyms.md)

**[General introduction](general-introduction.md)**

**[Chapter 1: Project context](chapters/chapter-1-project-context.md)**

- [1.1 Host organization](chapters/chapter-1-project-context.md#11-host-organization)
- [1.2 Problem statement](chapters/chapter-1-project-context.md#12-problem-statement)
- [1.3 Existing solutions](chapters/chapter-1-project-context.md#13-existing-solutions)
- [1.4 Proposed solution](chapters/chapter-1-project-context.md#14-proposed-solution)
- [1.5 Working methodology](chapters/chapter-1-project-context.md#15-working-methodology)

**[Chapter 2: Requirements](chapters/chapter-2-requirements.md)**

- [2.1 Actors](chapters/chapter-2-requirements.md#21-actors)
- [2.2 Functional requirements](chapters/chapter-2-requirements.md#22-functional-requirements)
- [2.3 Non-functional requirements](chapters/chapter-2-requirements.md#23-non-functional-requirements)
- [2.4 Use cases](chapters/chapter-2-requirements.md#24-use-cases)
- [2.5 Product backlog](chapters/chapter-2-requirements.md#25-product-backlog)
- [2.6 Sprints](chapters/chapter-2-requirements.md#26-sprints)

**[Chapter 3: Architecture and design](chapters/chapter-3-architecture-and-design.md)**

- [3.1 Technology choices](chapters/chapter-3-architecture-and-design.md#31-technology-choices)
- [3.2 Physical architecture](chapters/chapter-3-architecture-and-design.md#32-physical-architecture)
- [3.3 Logical architecture](chapters/chapter-3-architecture-and-design.md#33-logical-architecture)
- [3.4 Domain model](chapters/chapter-3-architecture-and-design.md#34-domain-model)
- [3.5 Database](chapters/chapter-3-architecture-and-design.md#35-database)

**[Chapter 4: Sprint 1, Foundations and authentication](chapters/chapter-4-sprint-1-authentication.md)**

- [4.1 Sprint backlog](chapters/chapter-4-sprint-1-authentication.md#41-sprint-backlog)
- [4.2 Analysis](chapters/chapter-4-sprint-1-authentication.md#42-analysis)
- [4.3 Design](chapters/chapter-4-sprint-1-authentication.md#43-design)
- [4.4 Implementation](chapters/chapter-4-sprint-1-authentication.md#44-implementation)
- [4.5 Tests](chapters/chapter-4-sprint-1-authentication.md#45-tests)
- [4.6 Review and retrospective](chapters/chapter-4-sprint-1-authentication.md#46-review-and-retrospective)

**[Chapter 5: Sprint 2, Businesses and staff](chapters/chapter-5-sprint-2-businesses-and-staff.md)**

- [5.1 Sprint backlog](chapters/chapter-5-sprint-2-businesses-and-staff.md#51-sprint-backlog)
- [5.2 Analysis](chapters/chapter-5-sprint-2-businesses-and-staff.md#52-analysis)
- [5.3 Design](chapters/chapter-5-sprint-2-businesses-and-staff.md#53-design)
- [5.4 Implementation](chapters/chapter-5-sprint-2-businesses-and-staff.md#54-implementation)
- [5.5 Tests](chapters/chapter-5-sprint-2-businesses-and-staff.md#55-tests)
- [5.6 Review and retrospective](chapters/chapter-5-sprint-2-businesses-and-staff.md#56-review-and-retrospective)

**[Chapter 6: Sprint 3, Services, resources and availability](chapters/chapter-6-sprint-3-services-and-availability.md)**

- [6.1 Sprint backlog](chapters/chapter-6-sprint-3-services-and-availability.md#61-sprint-backlog)
- [6.2 Analysis](chapters/chapter-6-sprint-3-services-and-availability.md#62-analysis)
- [6.3 Design](chapters/chapter-6-sprint-3-services-and-availability.md#63-design)
- [6.4 Implementation](chapters/chapter-6-sprint-3-services-and-availability.md#64-implementation)
- [6.5 Tests](chapters/chapter-6-sprint-3-services-and-availability.md#65-tests)
- [6.6 Review and retrospective](chapters/chapter-6-sprint-3-services-and-availability.md#66-review-and-retrospective)

**[Chapter 7: Sprint 4, Booking engine](chapters/chapter-7-sprint-4-booking-engine.md)**

- [7.1 Sprint backlog](chapters/chapter-7-sprint-4-booking-engine.md#71-sprint-backlog)
- [7.2 Analysis](chapters/chapter-7-sprint-4-booking-engine.md#72-analysis)
- [7.3 Design](chapters/chapter-7-sprint-4-booking-engine.md#73-design)
- [7.4 Implementation](chapters/chapter-7-sprint-4-booking-engine.md#74-implementation)
- [7.5 Tests](chapters/chapter-7-sprint-4-booking-engine.md#75-tests)
- [7.6 Review and retrospective](chapters/chapter-7-sprint-4-booking-engine.md#76-review-and-retrospective)

**[Chapter 8: Sprint 5, Notifications, public pages and administration](chapters/chapter-8-sprint-5-notifications-and-administration.md)**

- [8.1 Sprint backlog](chapters/chapter-8-sprint-5-notifications-and-administration.md#81-sprint-backlog)
- [8.2 Analysis](chapters/chapter-8-sprint-5-notifications-and-administration.md#82-analysis)
- [8.3 Design](chapters/chapter-8-sprint-5-notifications-and-administration.md#83-design)
- [8.4 Implementation](chapters/chapter-8-sprint-5-notifications-and-administration.md#84-implementation)
- [8.5 Tests](chapters/chapter-8-sprint-5-notifications-and-administration.md#85-tests)
- [8.6 Review and retrospective](chapters/chapter-8-sprint-5-notifications-and-administration.md#86-review-and-retrospective)

**[Chapter 9: Validation and remaining work](chapters/chapter-9-validation-and-remaining-work.md)**

- [9.1 Testing approach](chapters/chapter-9-validation-and-remaining-work.md#91-testing-approach)
- [9.2 Results](chapters/chapter-9-validation-and-remaining-work.md#92-results)
- [9.3 Known limits](chapters/chapter-9-validation-and-remaining-work.md#93-known-limits)
- [9.4 Remaining work](chapters/chapter-9-validation-and-remaining-work.md#94-remaining-work)

**[General conclusion](general-conclusion.md)**

**[Bibliography](bibliography.md)**

**Annexes**

- [Annex A: Getting started](annexes/annex-a-getting-started.md)
- [Annex B: Configuration](annexes/annex-b-configuration.md)
- [Annex C: Architecture](annexes/annex-c-architecture.md)
- [Annex D: Data model](annexes/annex-d-data-model.md)
- [Annex E: Accounts and access](annexes/annex-e-accounts-and-access.md)
- [Annex F: Businesses](annexes/annex-f-businesses.md)
- [Annex G: Bookings](annexes/annex-g-bookings.md)
- [Annex H: Emails and scheduled tasks](annexes/annex-h-emails-and-tasks.md)
- [Annex I: API reference](annexes/annex-i-api-reference.md)
