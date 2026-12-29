# Abstract

Many service businesses, such as salons, barbers, spas and restaurants, still manage appointments by phone, by messaging or on paper. This leads to double bookings, forgotten appointments and lost time, while their customers cannot see what is free or book outside opening hours.

This project presents **Bookie**, a multi-tenant booking platform. Each business manages its staff, services, resources, opening hours and bookings in its own space. Its customers browse, see the times that are really free, and book one. The heart of the platform is a booking engine that never gives the same person or resource to two customers at once, even when they ask at the same moment: a lock orders the requests, and a PostgreSQL exclusion constraint guarantees the result.

The work delivered is the server side: a NestJS API written in TypeScript on Bun, a PostgreSQL database, and a package of types and validation schemas ready to be shared with a web application. It is verified by 327 automated tests. The web application, online payment and statistics are specified as the next steps.

**Keywords:** appointment booking, multi-tenancy, concurrency, exclusion constraint, NestJS, PostgreSQL, TypeORM, TypeScript, Scrum.

---

[← Acknowledgements](acknowledgements.md) · [Contents](../README.md) · [Résumé →](resume.md)
