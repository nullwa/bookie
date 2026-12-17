# Front matter

## Acknowledgements

I would like to express my sincere gratitude to **[Academic supervisor]**, my academic supervisor, for their guidance, their availability and the rigour of their advice throughout this project.

I also thank **[Professional supervisor]** and the whole team of **[Host organization]** for welcoming me, for the trust they placed in me, and for the time they devoted to sharing their experience.

My thanks go as well to the members of the jury for agreeing to evaluate this work, and to all the teachers of **[University / Institute]** for the knowledge they passed on during my studies.

Finally, I thank my family and friends for their constant support.

---

## Abstract

Service businesses such as salons, clinics, barbers and coaches still manage many of their appointments by phone, by messaging applications or on paper. This leads to double bookings, forgotten appointments, no-shows and a heavy administrative load, while their clients cannot see availability or book outside opening hours.

This project presents **Bookie**, a multi-tenant Software as a Service platform that centralizes appointment booking and business management. Each business gets an isolated workspace in which it manages its services, staff, resources, opening hours, bookings and revenue; its clients browse services and book online, receive confirmations and reminders, and pay online through local (ClicToPay) or international (Stripe) payment providers. A platform administrator supervises the tenants and the subscription plans.

The platform is built as a TypeScript monorepo: a NestJS API backed by PostgreSQL through Drizzle ORM, a Next.js web application, and a shared package of types and validation schemas that keeps both sides consistent. The project was carried out following the Scrum methodology, in six sprints.

**Keywords:** SaaS, multi-tenancy, appointment booking, NestJS, PostgreSQL, Drizzle ORM, Next.js, TypeScript, Scrum.

---

## Résumé

Les entreprises de services, telles que les salons, les cliniques, les barbiers ou les coachs, gèrent encore une grande partie de leurs rendez-vous par téléphone, par messagerie ou sur papier. Il en résulte des doubles réservations, des rendez-vous oubliés, des absences et une charge administrative importante, tandis que leurs clients ne peuvent ni consulter les disponibilités ni réserver en dehors des heures d'ouverture.

Ce projet présente **Bookie**, une plateforme SaaS multi-locataire qui centralise la prise de rendez-vous et la gestion d'activité. Chaque entreprise dispose d'un espace isolé dans lequel elle gère ses prestations, son personnel, ses ressources, ses horaires, ses réservations et son chiffre d'affaires ; ses clients consultent les prestations et réservent en ligne, reçoivent des confirmations et des rappels, et paient en ligne via des prestataires locaux (ClicToPay) ou internationaux (Stripe). Un administrateur de la plateforme supervise les entreprises et les formules d'abonnement.

La plateforme est développée sous forme de monorepo TypeScript : une API NestJS adossée à PostgreSQL via Drizzle ORM, une application web Next.js, et un paquet partagé de types et de schémas de validation qui garantit la cohérence entre les deux. Le projet a été mené selon la méthodologie Scrum, en six sprints.

**Mots-clés :** SaaS, multi-locataire, prise de rendez-vous, NestJS, PostgreSQL, Drizzle ORM, Next.js, TypeScript, Scrum.

---

## List of acronyms

| Acronym | Meaning |
|---|---|
| API | Application Programming Interface |
| CORS | Cross-Origin Resource Sharing |
| CSRF | Cross-Site Request Forgery |
| CRUD | Create, Read, Update, Delete |
| DTO | Data Transfer Object |
| E2E | End to End (tests) |
| HTTP | HyperText Transfer Protocol |
| JWT | JSON Web Token |
| MVP | Minimum Viable Product |
| OAuth | Open Authorization |
| ORM | Object-Relational Mapping |
| OWASP | Open Worldwide Application Security Project |
| PFE | Projet de Fin d'Études (End-of-Studies Project) |
| PKCE | Proof Key for Code Exchange |
| REST | Representational State Transfer |
| SaaS | Software as a Service |
| SQL | Structured Query Language |
| UML | Unified Modeling Language |
| XSS | Cross-Site Scripting |

---

[← Previous: Cover and contents](README.md) · [Contents](README.md) · [Next: General introduction →](01-general-introduction.md)
