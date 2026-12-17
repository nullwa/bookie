# General introduction

Over the last decade, digital tools have changed the way consumers interact with service providers. Booking a restaurant table, a medical consultation or a haircut online has become an everyday habit, and clients now expect to see availability, choose a time and receive a confirmation in a few clicks, at any hour.

Yet a large share of small and medium service businesses still rely on the phone, on messaging applications and on paper agendas. These methods do not scale: the person answering the phone is often the one serving clients, appointments are lost or duplicated, no-shows go unpunished, and the owner has no consolidated view of activity or revenue. Generic calendar tools only solve part of the problem, and the specialized platforms that exist are often designed for other markets, priced in foreign currencies, or unable to accept local payment methods.

It is in this context that the **Bookie** project was born. Its objective is to design and develop a multi-tenant SaaS platform that lets any service business manage its appointments, staff, services, clients and revenue from a single web dashboard optimized for mobile devices, and lets its clients book and pay online. The platform must guarantee the isolation of each business's data, prevent double bookings, reduce no-shows through confirmations and reminders, and support both local and international online payment.

This report describes the work carried out to achieve this objective. It is organized as follows:

- **Chapter 1 — [Project context](02-chapter-1-project-context.md)** presents the host organization, the problem statement, a study of existing solutions, the proposed solution and the working methodology.
- **Chapter 2 — [Requirements analysis and specification](03-chapter-2-requirements.md)** identifies the actors, specifies the functional and non-functional requirements, models the use cases and establishes the product backlog and release planning.
- **Chapter 3 — [Architecture and design](04-chapter-3-architecture-and-design.md)** justifies the technology choices and presents the architecture, the domain model and the database design.
- **Chapters 4 to 9** describe the six sprints of the project, from [foundations and authentication](05-sprint-1-authentication.md) to [dashboards and administration](10-sprint-6-dashboards-and-administration.md). Each sprint chapter presents its backlog, its design, its implementation and its tests.
- The **[general conclusion](11-general-conclusion.md)** summarizes the results and opens perspectives for the evolution of the platform.

---

[← Previous: Front matter](00-front-matter.md) · [Contents](README.md) · [Next: Chapter 1 — Project context →](02-chapter-1-project-context.md)
