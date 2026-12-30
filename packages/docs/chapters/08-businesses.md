# Chapter 8: Businesses

This chapter describes how a business is created and configured, who works there, what it offers, and how it is paused or closed.

## 8.1 Creating one

An owner creates a business with `POST /businesses`. Only the name is required; the time zone is `Africa/Tunis` and the currency `TND` unless given.

Its public address, the slug, is made from the name: "Salon Yasmine" becomes `salon-yasmine`, or `salon-yasmine-2` if that is taken. It never changes, even if the business is renamed, because the staff sign in with it.

A new business is closed and has no services. To be found and booked, it needs [services](#84-services) and [opening hours](09-availability-and-bookings.md#91-opening-hours).

The currency (`TND`, `EUR` or `USD`) cannot change once there are services, since their prices are in it (`CURRENCY_LOCKED`).

### Plans

An owner's plan limits how many businesses they have:

| Plan | Businesses |
| --- | --- |
| `standard`, for every new account | 1 |
| `enterprise` | No limit |

One too many answers `BUSINESS_LIMIT_REACHED`. The account of the owner is locked while its businesses are counted, so two requests sent together cannot exceed the limit. An admin changes the plan with `PATCH /users/:id/plan`. An owner moved to a lower plan keeps the businesses they have. Nothing charges for a plan yet.

## 8.2 Public pages

Visitors browse without an account:

- `GET /businesses` lists the businesses that offer something, 20 per page. `search` looks in the name, description, address and services.
- `GET /businesses/:slug` gives everything a booking page needs: the profile, photos, rules, week, and the services with who performs them.

Hidden services, deactivated people and paused businesses are left out, and so are email addresses.

## 8.3 Staff

The owner and managers create accounts with `POST /staff`: a username, a name, a password and a role. The person signs in at once with `<username>@<slug>.bookie`, e.g. `grace@salon-yasmine.bookie`. Such an account belongs to one business.

| Action | Owner | Manager | Staff |
| --- | :-: | :-: | :-: |
| See the staff | ✓ | ✓ | ✓ |
| Create a staff member, reset their password | ✓ | ✓ | |
| Create a manager, reset their password | ✓ | | |
| Change a role, deactivate, reactivate, delete | ✓ | | |

The owner is on the staff of each of their businesses, first in the list, and can perform services like anyone else. Their own account is not managed from there.

Deactivating someone keeps their bookings, and lists them in the answer so they can be [given to someone else](09-availability-and-bookings.md#97-when-something-changes). Deleting is refused while they have bookings to come.

Managers and staff find their business at `GET /staff/me`.

## 8.4 Services

A service has a name, a duration (5 minutes to 24 hours), a price, and optionally a break after it (up to 4 hours) during which its person and resource stay busy.

Prices are integers in the smallest unit of the currency: `25000` is 25 TND, `2500` is 25 EUR.

What a booking takes is decided when the service is created, and cannot change afterwards:

| Send | A booking takes | Example |
| --- | --- | --- |
| Neither, or only `staffIds` | Someone | A haircut |
| Only `resourceTypeId` | A resource | A table |
| Both | Someone and a resource | A massage |

Without `staffIds`, a service that needs someone is performed by everyone but the owner, or by the owner if they work alone. As many bookings fit at the same time as there are people free to perform it.

`isActive: false` hides a service from clients; the business can still book it. The owner and managers create and change services; only the owner deletes them, and not while there are bookings to come.

## 8.5 Resources

A resource is something other than a person that gets booked: a table, a room, a court. It has a type, a name unique in the business, and a capacity.

The types are one list for the whole platform. Admins manage it. An owner suggests a type with `POST /resources/types`, and nobody can use it until an admin approves it. Refusing a suggestion is deleting it. A type in use cannot be deleted.

When someone books, they give a number of guests, and get the smallest free resource that is big enough. The business can choose another one later. A capacity cannot go below the guests of a booking to come.

## 8.6 Customers

Anyone who booked at a business is its customer. `GET /businesses/mine/:id/customers` lists them for everyone who works there, with their number of bookings and no-shows, and their last visit.

The owner and managers can block a customer. They can then no longer book or move a booking there themselves (`CUSTOMER_BLOCKED`), but keep the bookings they have, and the business can still book for them.

## 8.7 Pictures

Pictures are sent as a form (`multipart/form-data`) with one `picture` field:

| Picture | Route |
| --- | --- |
| Someone's avatar | `PUT /users/me/avatar` |
| A business's logo | `PUT /businesses/mine/:id/logo` |
| A business's photos, 10 at most | `POST /businesses/mine/:id/photos` |

JPEG, PNG and WebP are accepted, up to 5 MB. The type is read from the file's content, not its name. `PUT …/photos` with every `photoIds` changes their order.

Files are stored in `API_UPLOADS_DIR` under random names, and served to anyone at `<API_URL>/uploads`. A replaced picture is deleted at once; a nightly task deletes those nothing uses.

> Pictures are kept exactly as they were sent. A photo can contain the place where it was taken, so the web app should resize it before uploading, which removes that.

## 8.8 Pausing and closing

`POST /businesses/mine/:id/pause` hides a business from clients and stops new bookings. Its bookings to come stay, and are listed in the answer. `…/resume` opens it again.

A business still paused after 30 days is deleted, with the accounts of its staff. The owner is emailed 7 days and 1 day before. It is never deleted while it has bookings to come, nor less than a day after an email.

There is no route to delete a business directly. It is also deleted with its owner's account.

---

[← Chapter 7](07-accounts-and-access.md) · [Contents](../README.md) · [Chapter 9 →](09-availability-and-bookings.md)
