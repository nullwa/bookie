# Chapter 6: Data model

The tables are created from the entities in `apps/api/modules/*/entities`. Ids are integers. Every entity table has `created_at` and `updated_at`, and instants are stored with their time zone (`timestamptz`).

## 6.1 Tables and relations

```mermaid
erDiagram
    users ||--o{ user_sessions : "is signed in with"
    user_sessions ||--o{ user_tokens : "is renewed by"
    users ||--o{ businesses : owns
    users ||--o{ staff : "works as"
    businesses ||--o{ staff : employs
    businesses ||--o{ services : offers
    businesses ||--o{ resources : has
    businesses ||--o{ business_photos : shows
    businesses ||--o{ availabilities : "opens and blocks"
    businesses ||--o{ blocked_customers : refuses
    users ||--o{ blocked_customers : "is refused"
    resource_types ||--o{ resources : classifies
    resource_types |o--o{ services : "is booked by"
    staff }o--o{ services : performs
    staff |o--o{ availabilities : "is blocked by"
    resources |o--o{ availabilities : "is blocked by"
    services ||--o{ bookings : "is booked in"
    businesses ||--o{ bookings : receives
    users ||--o{ bookings : makes
    staff |o--o{ bookings : "is busy with"
    resources |o--o{ bookings : "is taken by"
```

*Figure 6.1. Tables and their relations.*

`login_attempts` stands alone: it counts sign-ins by email address, whether or not an account exists.

## 6.2 Accounts

**`users`** holds everyone: admins, owners, managers, staff and clients.

| Column | Notes |
| --- | --- |
| `email` | Unique. Empty for a [placeholder](09-availability-and-bookings.md#booking-for-a-customer) and for a deleted account |
| `password` | An argon2id hash, empty for an account that only uses Google. Never read by default |
| `first_name`, `last_name`, `phone`, `avatar_url` | The profile |
| `role`, `abilities` | See [Roles and abilities](07-accounts-and-access.md#72-roles-and-abilities) |
| `plan` | `standard` or `enterprise`; only matters for owners |
| `google_id` | Unique. The linked Google account |
| `email_verified_at`, `is_active` | Whether they can sign in |
| `verification_email_sent_at`, `password_reset_email_sent_at` | For the cooldown between emails |

A phone number is unique among clients and verified accounts. An owner who has not verified their address cannot keep a number from the person it belongs to.

**`user_sessions`** has one row per device signed in: its user agent, IP address, last use and expiry. **`user_tokens`** has the SHA-256 hash of each refresh token, and when it was used. The tokens themselves are never stored.

## 6.3 Businesses

**`businesses`** has the profile (`name`, `slug`, `description`, `phone`, `address`, `logo_url`), the `timezone` and `currency`, the [booking rules](09-availability-and-bookings.md#rules-of-a-business) and `paused_at`.

**`staff`** links an account to a business. The owner has a row in each of their businesses; a manager or staff member has one.

**`services`** has a `duration` and a `break_after` in minutes, and a `price`. `resource_type_id` and `needs_both` tell what a booking takes:

| `resource_type_id` | `needs_both` | A booking takes | Example |
| --- | --- | --- | --- |
| Empty | `false` | Someone | A haircut |
| Set | `false` | A resource | A table |
| Set | `true` | Someone and a resource | A massage |

`services_staff` says who performs what.

**`resource_types`** is one list for the whole platform. **`resources`** are the ones a business has, each with a `capacity`.

Prices are integers in the smallest unit of the currency. `25000` is 25 TND, which has three decimals; `2500` is 25 EUR or USD.

## 6.4 Calendar

**`availabilities`** has two kinds of rows, told apart by `type`:

| `type` | Columns | Meaning |
| --- | --- | --- |
| `hours` | `weekday` (1 is Monday), `opens_at`, `closes_at` | Open every week, in minutes from midnight where the business is. Above `1440` it closes the next day |
| `blocked` | `starts_at`, `ends_at`, `weekly`, `reason`, and `staff_id` or `resource_id` or neither | Not available: one person, one resource, or the whole business |

A check constraint keeps the two kinds from mixing.

**`bookings`** links a customer, a business and a service, with the person and the resource it takes.

| Column | Notes |
| --- | --- |
| `starts_at`, `ends_at`, `busy_until` | `busy_until` adds the break after the service |
| `staff_id`, `is_assigned` | While `is_assigned` is `false`, the person only [holds the time](09-availability-and-bookings.md#when-nobody-is-chosen) |
| `resource_id`, `guests` | Both set, or both empty |
| `price`, `currency`, `change_notice` | Copied when booking, so later changes do not apply to it |
| `confirmed_at`, `cancelled_at`, `came` | The [status](09-availability-and-bookings.md#95-status) follows from these |
| `cancelled_by`, `cancel_reason`, `note` | What each side said |
| `is_outside_hours` | The business chose to have it while closed |
| `*_sent_at`, `confirmation_reminded_at` | Which emails were sent |

## 6.5 Rules enforced by the database

| Rule | How |
| --- | --- |
| Nobody has two bookings at once | `bookings_staff_busy_until_exclusion` |
| No resource is booked twice at once | `bookings_resource_busy_until_exclusion` |
| A booking takes someone or a resource, and has guests only with a resource | `bookings_taken_check` |
| A booking ends after it starts | `bookings_times_check` |
| One account per email and per Google account | `users_email_unique`, `users_google_id_unique` |
| One phone number per client or verified account | `users_phone_held_unique` |
| One address (slug) per business | `businesses_slug_unique`, ignoring deleted ones |
| One name per resource in a business | `resources_business_id_name_unique`, ignoring deleted ones |

The two exclusions need the `btree_gist` extension, which TypeORM enables. They are checked when a transaction ends, so two bookings can swap places inside one.

## 6.6 What deletion does

| Deleted | Without bookings | With past bookings |
| --- | --- | --- |
| Service, resource | Removed | Hidden (`deleted_at`) |
| Manager or staff account | Removed | Hidden and emptied; the name stays on the bookings |
| Client or owner account | Removed | Emptied, and shown as "Deleted account" |
| Business | Removed | Hidden; its staff accounts are deleted as above |

Emptied means no email, password, phone number or picture. Deletion is refused while there are bookings to come.

## 6.7 Origin of the model

The domain started from this sketch.

![Sketch of the domain: a business, its employees, its resources, their slots, and the clients who book them](../figures/domain-sketch.png)

*Figure 6.2. Initial sketch of the domain.*

The model that was built differs in three ways:

- slots are not stored, but [computed](05-design-decisions.md#d-17-free-times-and-statuses-are-computed);
- a service links a booking to its duration, its price and who performs it;
- a booking takes a person, a resource or both, rather than a resource held by an employee.

---

[← Chapter 5](05-design-decisions.md) · [Contents](../README.md) · [Chapter 7 →](07-accounts-and-access.md)
