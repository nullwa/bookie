# Résumé

De nombreuses entreprises de services, comme les salons, les barbiers, les spas ou les restaurants, gèrent encore leurs rendez-vous par téléphone, par messagerie ou sur papier. Il en résulte des doubles réservations, des rendez-vous oubliés et du temps perdu, tandis que leurs clients ne peuvent ni voir les disponibilités ni réserver en dehors des heures d'ouverture.

Ce projet présente **Bookie**, une plateforme de réservation multi-locataire. Chaque entreprise gère dans son propre espace son personnel, ses prestations, ses ressources, ses horaires et ses réservations. Ses clients consultent les créneaux réellement libres et en réservent un. Le cœur de la plateforme est un moteur de réservation qui n'attribue jamais la même personne ou la même ressource à deux clients à la fois, même s'ils la demandent au même instant : un verrou ordonne les demandes, et une contrainte d'exclusion de PostgreSQL garantit le résultat.

Le travail livré est la partie serveur : une API NestJS écrite en TypeScript et exécutée par Bun, une base de données PostgreSQL, et un paquet de types et de schémas de validation prêt à être partagé avec une application web. Elle est vérifiée par 327 tests automatisés. L'application web, le paiement en ligne et les statistiques constituent les prochaines étapes.

**Mots-clés :** prise de rendez-vous, multi-locataire, concurrence, contrainte d'exclusion, NestJS, PostgreSQL, TypeORM, TypeScript, Scrum.

---

[← Abstract](abstract.md) · [Contents](../README.md) · [List of figures →](list-of-figures.md)
