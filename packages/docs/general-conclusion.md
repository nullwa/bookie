# General conclusion

This project set out to give service businesses a reliable way to take bookings online. The main difficulty was not to display a calendar but to keep it true: when several customers ask at once, when an employee falls ill, when the clocks change.

The work resulted in the complete server side of **Bookie**:

- accounts with sessions that can be revoked at once, and sign-in with Google;
- businesses separated from each other, with their teams and rights;
- one model of services that suits a hairdresser, a restaurant and a spa;
- free times computed from the opening hours, blocked times and bookings;
- a booking engine that a lock keeps orderly and a database constraint keeps correct;
- emails at the useful moments, and the administration of the platform.

It is covered by 327 automated tests, documented, and ready to serve a web application.

## Personal contribution

> *[To complete: what the project taught you, technically and professionally.]*

## Difficulties encountered

> *[To complete from your own experience. Subjects worth discussing: concurrent bookings, bookings without a chosen person, nights and changes of clock, deleting an account without losing the history.]*

## Perspectives

After the [remaining work](chapters/chapter-9-validation-and-remaining-work.md#94-remaining-work), several evolutions are possible:

| Perspective | Description |
| --- | --- |
| Mobile application | For customers and staff, with push notifications, on the same API |
| Reminders by SMS or WhatsApp | More visible than an email |
| Waiting list | Offer a cancelled time to those who wanted it |
| Smarter assignment | Balance the work between employees, or group appointments |
| Calendar synchronization | Show bookings in Google Calendar or Outlook |
| Languages | Arabic and French besides English |

---

[← Chapter 9](chapters/chapter-9-validation-and-remaining-work.md) · [Contents](README.md) · [Bibliography →](bibliography.md)
