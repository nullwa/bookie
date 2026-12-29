# General introduction

Booking a table, a haircut or a medical consultation online has become ordinary. Customers expect to see what is free, choose a time and receive a confirmation, at any hour.

Yet many small service businesses still rely on the phone, on messaging applications and on paper. The person who answers the phone is often the one serving customers. Appointments get lost or written twice, and nobody can tell at a glance how the week looks.

The **Bookie** project addresses this need. Its objective is a platform on which any service business can manage its staff, services, schedule and bookings, and on which its customers can book by themselves. One technical requirement dominates the others: two customers must never obtain the same person, or the same table, at the same time.

This report covers the design and development of the platform's server side, which holds all of its rules. The web application that will use it is part of the remaining work, presented as such.

The report is organized as follows:

- **[Chapter 1](chapters/chapter-1-project-context.md)** presents the host organization, the problem, the existing solutions, the proposed solution and the methodology.
- **[Chapter 2](chapters/chapter-2-requirements.md)** identifies the actors, specifies the requirements and organizes them into a product backlog.
- **[Chapter 3](chapters/chapter-3-architecture-and-design.md)** justifies the technology choices and presents the architecture, the domain model and the database.
- **Chapters 4 to 8** describe the five sprints, from [authentication](chapters/chapter-4-sprint-1-authentication.md) to [notifications and administration](chapters/chapter-8-sprint-5-notifications-and-administration.md).
- **[Chapter 9](chapters/chapter-9-validation-and-remaining-work.md)** reports the results of the tests, the known limits and the remaining work.
- The **[general conclusion](general-conclusion.md)** summarizes the project and its perspectives.
- The **annexes** are the technical reference: installation, configuration, data model, rules and routes of the API.

---

[← List of acronyms](front-matter/list-of-acronyms.md) · [Contents](README.md) · [Chapter 1 →](chapters/chapter-1-project-context.md)
