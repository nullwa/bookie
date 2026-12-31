# Chapter 1: Product overview

Bookie is a multi-tenant scheduling platform for service businesses: salons, barbers, spas, medical and therapy practices, studios and restaurants. A business manages its staff, services, resources, opening hours and bookings; its customers see the times that are really free and book one.

This chapter defines the product, its scope and its current state.

## 1.1 Positioning

The product reference is Acuity Scheduling: a business publishes its services and availability, and its customers book online. Bookie takes the following positions of its own:

| Subject | Position |
| --- | --- |
| Customers | One account for every business, never one per business. A customer sees all of their bookings in one place |
| Browsing | Businesses, services and free times are public. Only booking requires an account |
| What is booked | A person's time, a resource such as a table or a room, or both |
| Several businesses | One owner can run several, on the enterprise plan |
| Control | The business approves its bookings by default, and nothing cancels a booking on its behalf |
| Market | Tunisia first: the defaults are the `Africa/Tunis` time zone and the Tunisian dinar. Euros and US dollars are supported |

## 1.2 Kinds of business

One model covers three situations, which differ only by what a booking takes:

| Business | A booking takes | Bookings at the same time |
| --- | --- | --- |
| Salon, barber, clinic with a team | A staff member, chosen by the customer or left open | As many as there are people who perform the service |
| Therapist or doctor working alone | The owner, automatically | One |
| Restaurant, sports club, meeting rooms | A resource, chosen by the platform from the number of guests | As many as there are resources that fit |

A service can also require a person and a resource together, such as a massage that needs a therapist and a room.

## 1.3 Scope and state

| Part | State |
| --- | --- |
| API: accounts, businesses, staff, services, resources, availability, bookings, emails, administration | Built and tested |
| Package shared between the API and the web application | Built; used by the API |
| Public website | Home page built, in French, Arabic and English |
| Dashboard | Not started |
| Online payment | Not started |
| Production deployment | Not prepared: there are no database migrations and no hosting |

The API is internal. It serves Bookie's own web application and is not offered to third parties. [Status and roadmap](12-status-and-roadmap.md) lists what remains in detail.

---

[Contents](../README.md) · [Chapter 2 →](02-requirements.md)
