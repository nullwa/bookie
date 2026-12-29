# Bookie

Bookie is a multi-tenant booking platform for service businesses: salons, barbers, clinics, coaches, consultants and anyone else who works by appointment. Business owners manage their services, availability, bookings, clients and revenue; their clients browse services and book online.

The requirements, design and technical decisions are documented in [`packages/docs`](packages/docs/README.md).

## Stack

| Concern                     | Choice                                        |
| --------------------------- | --------------------------------------------- |
| Runtime and package manager | [Bun](https://bun.sh) 1.4.5, with workspaces  |
| Monorepo tasks              | [Turborepo](https://turborepo.dev)            |
| API                         | [NestJS](https://nestjs.com) 12 (Express)     |
| Database                    | PostgreSQL with [TypeORM](https://typeorm.io) |
| Validation                  | [Zod](https://zod.dev) 4                      |
| Language                    | TypeScript 7                                  |

## Repository layout

```
bookie/
├── apps/
│   └── api/              # NestJS API
├── packages/
│   ├── kit/              # @bookie/kit: types, constants and schemas shared by the API and the web app
│   ├── config-ts/        # @bookie/config-ts: shared tsconfig presets
│   └── docs/             # documentation and knowledge base (not a package)
├── .env.example          # template of the environment variables: copy it to .env
├── .env                  # environment variables for every app (not committed)
└── turbo.json
```

## Getting started

### Prerequisites

- Bun 1.4.5 or later
- PostgreSQL, with a database for Bookie (e.g. `createdb bookie`)

### Setup

1. Install the dependencies:

   ```sh
   bun install
   ```

2. Copy `.env.example` to `.env` at the repository root, and fill in `DATABASE_URL`:

   ```sh
   cp .env.example .env
   ```

   The API validates these at startup and lists any that are missing or invalid. Behind a load balancer or reverse proxy, set `API_TRUST_PROXY` to the number of proxies, so rate limits count each client's IP rather than the proxy's.

   Emails (the verification link sent at registration, password reset links, and the notice that a password was changed) go through the SMTP server in `MAIL_HOST`, `MAIL_PORT`, `MAIL_USER` and `MAIL_PASS`, from `MAIL_FROM_NAME` and `MAIL_FROM_EMAIL`, with `MAIL_SUPPORT_EMAIL` at the bottom. Links in them point to `API_URL` (`http://localhost:<API_PORT>` unless set), and an address gets at most one email of each kind per `AUTH_EMAIL_COOLDOWN` (1 minute). Password reset links open the web app at `MAIL_FRONTEND_URL` (`/reset-password?token=…`), the "password changed" email links to its `/forgot-password` page, as do the buttons on the pages the API shows. A [Mailtrap](https://mailtrap.io) sandbox catches them during development; or leave `MAIL_HOST` empty to write each email to the API's log, link included. Production refuses to start without it. Tests never send emails.

   Google sign-in goes through Passport (`passport-google-oauth20`) with `GOOGLE_CLIENT` and `GOOGLE_SECRET` (an empty `GOOGLE_CLIENT` turns it off). The web app sends the browser to `GET /auth/google`; Google comes back to `GET /auth/google/callback`, so add `<API_URL>/auth/google/callback` to the client's authorized redirect URIs. The API then redirects to `MAIL_FRONTEND_URL/auth/google/callback#refreshToken=…`, a token that lives 2 minutes and works once, which the web app swaps at `POST /auth/refresh` for a normal pair (or `#error=<code>` on a failure). A Google account with the same email as an existing account is linked to it. An account that only signs in with Google chooses a first password with the usual reset link: password sign-in answers `PASSWORD_NOT_SET` and emails it. A new Google account becomes a client; send the browser to `GET /auth/google?role=owner` from the business sign-up page to create an owner.

   Each sign-in starts a session (`user_sessions`): the user's devices, listed at `GET /auth/sessions` and signed out one by one at `DELETE /auth/sessions/:id`. Access tokens carry their session (`sid`), and every request reads the account and the session, so signing out, a password change elsewhere, a deactivation or a change of rights applies at once. A signed-in user links a Google account from the settings with `POST /auth/google/link` (a short-lived cookie) then `GET /auth/google?link=1`, and unlinks it with `DELETE /auth/google` once they have a password; the web app and the API must be on the same site for the cookie to come back.

   A refresh token works once. For 30 seconds after its first use it still gets a pair, so two tabs refreshing together don't pass for a theft; after that, sending it again ends its session.

   Password sign-in is limited to 5 attempts a minute per IP address, and to 10 per 15 minutes per email address wherever they come from (`login_attempts`). A successful sign-in or a password reset starts the count again.

   A user deletes their own account with `POST /auth/delete-account` and their password; an account that only signs in with Google chooses a password first. Admins can't delete theirs. Deleting an owner's account deletes their businesses. It is refused while they, or their businesses, have bookings to come.

   Past bookings are never deleted. A service, resource, staff member or business that has some is hidden instead (`deleted_at`), so the bookings still show its name, and its account is emptied: no email, password, phone or picture. A customer or an owner who deletes their account shows as "Deleted account". Without any booking, all of it is deleted for good (`UsersService.erase`).

   Anyone signed in reads their profile at `GET /auth/me` and changes their name, phone number or picture with `PATCH /users/me`. An admin lists the accounts, with the businesses each owns or works for, at `GET /users?search=&role=&page=`.

   Pictures are uploaded as a form with a `picture` field: `PUT /users/me/avatar` for a profile, `PUT /businesses/mine/:id/logo`, and `POST /businesses/mine/:id/photos` (`BUSINESS_MAX_PHOTOS`, 10; `PUT` with `photoIds` orders them, `DELETE …/photos/:photoId` removes one). JPEG, PNG or WebP, 5 MB at most, checked from the content of the file (`PICTURE_INVALID`). The files are in `API_UPLOADS_DIR` (`apps/api/uploads` unless set), served at `<API_URL>/uploads` with random names; back that folder up with the database. A replaced picture is deleted at once, and `PicturesTasks` deletes every night those nothing shows anymore. The files are kept as they were sent: a photo may still say where it was taken, so the web app should resize it before uploading. The full addresses are stored: update them if `API_URL` changes.

   An owner creates a business with `POST /businesses`, lists theirs at `GET /businesses/mine`, and reads one with its staff, or changes it, at `/businesses/mine/:id`. Their plan (`users.plan`) limits how many they can have: one on `standard`, which every account starts with, and any number on `enterprise` (`PLAN_MAX_BUSINESSES` in `@bookie/kit`). One too many answers `BUSINESS_LIMIT_REACHED`. An admin changes an owner's plan with `PATCH /users/:id/plan`; moving to a lower plan keeps the businesses they have.

   Anyone browses without signing in, and only needs an account to book. `GET /businesses?search=&page=` lists the businesses with something to book, 20 per page (`BUSINESSES_PER_PAGE`), and `GET /businesses/:slug` gives a business's page in one call: its week, and its services with the people to choose from. Then `GET /availability` gives the free times. It reads the access token if there is one (`@OptionalAuth()`), so the people of a business also see the times of its hidden services. No email, account id or hidden service is ever shown.

   A business creates the accounts of its managers and staff: the owner, or anyone there with the `staff:mod` ability (managers have it), sends `POST /staff` with the `businessId`, a username, a name, a password and a role. They sign in at once with `<username>@<business slug>.bookie`, e.g. `grace@salon-yasmine.bookie`. The slug is made from the business's name when it's created, and never changes. These addresses have no inbox: nothing is emailed to them, nobody can register with one, and a forgotten password is replaced with `POST /staff/:id/reset-password`. The account belongs to the business: the owner deactivates it (`POST /staff/:id/deactivate`, `…/reactivate`) or deletes it for good (`DELETE /staff/:id`), and it goes with the owner's account. Only the owner handles managers and changes roles. `GET /staff?businessId=` lists the staff of a business, and someone finds where they work at `GET /staff/me`. The owner is on the staff of each of their businesses, first in the list, but their own account isn't managed there.

   A business's services are under `/services`, created and listed with its `businessId`: a name, a duration in minutes, a price in the smallest unit of the business's currency (`25000` millimes is 25 TND, `2500` cents is 25 EUR) and the people who perform it (`staffIds`, from the staff list). Unless others are named, everyone but the owner performs a new service, or the owner if they work alone; as many bookings can be made at the same time as there are people who perform it. `PATCH` with `staffIds` hands it to anyone else, managers included. The owner and managers create and change services (`service:mod`), only the owner deletes them (`service:delete`), and staff see them (`service:view`). The currency (`TND` unless given, `EUR` or `USD`) is set on the business, and can't change once it has services (`CURRENCY_LOCKED`).

   Some businesses have something else booked, instead of someone's time or with it: tables, rooms, courts... These are resources. The admins keep the list of their types, the same for every business, with `POST`, `PATCH` and `DELETE /resources/types`; anyone signed in reads it at `GET /resources/types`. An owner can suggest a type with the same `POST`: nobody can use it until an admin approves it (`POST /resources/types/:id/approve`), or refuses it by deleting it. Each business defines its own resources under `/resources`: a type, a name and a capacity. A service created with a `resourceTypeId` books the resources of that type. Without `staffIds` nobody performs it, like a table; with them, a booking takes one of these people and a resource, like a massage, and both must be free. Neither can change afterwards; `needsStaff` tells which. `POST /bookings` then takes `guests` (1 unless given) and keeps the smallest free one that is big enough (`bookings_resource_busy_until_exclusion`); the business can choose another with `PATCH /bookings/:id` and a `resourceId`. The staff see these bookings and confirm, move or cancel them like any other.

   A business sets its week with `PUT /availability/hours`: ranges per weekday, in its time zone, two on a day with a break. One that closes at or before the time it opens ends the next day (`18:00` to `02:00`), and `GET /availability` gives each time on the date it starts. Until then it's closed. `POST /availability/blocked` blocks a time in its calendar, for everyone, for one person (`staffId`) or for one resource (`resourceId`), and `DELETE /availability/blocked/:id` frees it. Two dates instead of times block whole days (`endsAt` included), and one person's time can only be blocked within the opening hours. `weekly` repeats it every week, until it's deleted. Nothing can be blocked in the past. An owner's own time is blocked in all of their businesses.

   Bookings already made are never cancelled by such a change: the answer lists them in `bookings`, for the business to give to someone else, move or cancel. That goes for blocking a time, changing the opening hours, deactivating someone (`POST /staff/:id/deactivate`) and changing who performs a service (`PATCH /services/:id`). The blocked times and the opening hours keep listing them when read, until they're dealt with. Those nobody has taken go to someone else first, if there is anyone. The owner and managers (`staff:mod`) set the week, and block anyone's time or a resource; staff see both, and block only their own time. `GET /availability?serviceId=&date=` gives the times a service can start that day, every 15 minutes (`SLOT_STEP`), and who is free then; anyone can ask, signed in or not.

   `POST /bookings` books one of those times (`SLOT_TAKEN` for any other), for the signed-in user, with `staffId` or without, and maybe a `note` for the business. A customer needs a phone number on their account (`PHONE_REQUIRED`): clients must give one to register, and those who sign up with Google add it with `PATCH /users/me`. The booking takes that person's time at once: they aren't offered then anymore, and the database refuses a second booking (`bookings_staff_busy_until_exclusion`, which needs the `btree_gist` extension: TypeORM enables it). It stays `pending`, with its time kept, until someone of the business confirms it (`POST /bookings/:id/confirm`) or cancels it; it never cancels itself, and only confirms itself if the business chose so (`autoConfirm`). The customer and the business move it with `PATCH /bookings/:id` and cancel it with `POST /bookings/:id/cancel`, with a `reason` if they want, until it starts; `cancelledBy` says who did. Once it starts in less than its `changeNotice`, only the business can; but a customer can always cancel, not move, within 10 minutes of booking (`BOOKING_CANCEL_GRACE`), in case of a mistake. A booking keeps the price it was made at (`price`, `currency`), whatever the service costs later. `GET /bookings` lists the user's own bookings in every business, or those of a business with `?businessId=`, 100 per page (`BOOKINGS_PER_PAGE`): `from` and `to` (dates where the business is) give a week of a calendar, `status=pending,confirmed` those of some statuses, `customerId` those of one customer, and `order=desc` the latest first. `GET /businesses/mine/:id/customers?search=&page=` lists who booked at a business, with how many bookings and no-shows, for everyone who works there.

   Each business sets its rules for clients with `PATCH /businesses/mine/:id`, within `BOOKING_RULES`: how long before the start they can no longer move or cancel (`changeNotice`, 2 hours unless changed, up to 7 days; a booking keeps the one it was made with), how far ahead they book (`maxDaysAhead`, 90 days), how many bookings to come they can have (`maxUpcoming`, 5, `BOOKING_LIMIT_REACHED`), and whether these are confirmed at once (`autoConfirm`, no). Its owner and managers can also block a customer (`POST /businesses/mine/:id/customers/:customerId/block`, `…/unblock`): they can't book or move there themselves (`CUSTOMER_BLOCKED`), but keep their bookings.

   An owner pauses a business with `POST /businesses/mine/:id/pause`, and opens it again with `…/resume`. Paused, clients don't find it and can't book; its bookings to come stay. After 30 days (`BUSINESS_PAUSE_MAX`) `BusinessesTasks` deletes it for good, with the accounts of its staff, but keeps its past bookings. The owner is emailed 7 days and 1 day before (`BUSINESS_DELETION_NOTICES`); it is never deleted less than a day after an email, nor while it has bookings to come.

   A service can have a break (`breakAfter`, in minutes): its person and its resource stay busy that long after each booking (`bookings.busy_until`). Only other bookings wait for it: it may run after closing, or over a blocked time. The people of a business have no limits, and book at any time from now on, closed or not, as long as someone is free and nothing is blocked: a walk-in starts now, and doesn't have to give a phone number. `isOutsideHours` marks a booking they chose to have while closed.

   Once a booking has started, the business says if the customer came with `POST /bookings/:id/attendance`: `no_show` frees what is left of the time, and without an answer it is `completed` once it's over. Until then the business can still cancel it.

   Without `staffId`, `staff` is `null` until someone of the business takes the booking or is given it, with `PATCH /bookings/:id` and a `staffId`; when only one person performs the service, it's theirs at once. Meanwhile it holds the time of someone who could perform it (`is_assigned` is false), so there is always somebody for it. If that person is chosen for something else, blocked or deactivated, it goes to someone else (`calendar.util.ts`). If nobody has taken it 2 hours before it starts, it's given to whoever holds its time (`BookingsTasks`, every minute), or to someone else free if they can't come; the business can still change that.

   The owner, managers and staff book for a customer by adding `customer` (a name and a phone number); that booking is confirmed at once. The number finds the customer, whatever the business, or creates a placeholder: a `users` row without an email, which nobody can sign in to. Whoever signs up as a client with the number, or adds it to their profile, gets its bookings at once. **Nobody checks that the number is theirs**: it's up to the business to ask for the right one, and only placeholders can be taken over this way, never someone's account.

   Customers with an account are emailed when their booking is received, once it's confirmed (`BookingsTasks` checks every minute), and when the business moves or cancels it. They are reminded 24 hours before it starts (`BOOKING_REMINDER_NOTICE`), unless they were told it was confirmed or moved since. If it still isn't confirmed 2 hours before the start, they are told to check with the business, with its phone number. The business isn't emailed about each booking, but its owner is reminded of all those to confirm in one email: once a day (`BOOKING_REMINDER_INTERVAL`), every 3 hours for those that start within a day (`BOOKING_SOON_REMINDER_INTERVAL`), and 2 hours before. Managers and staff have no inbox.

   Scheduled tasks (`UsersTasks`): every hour, expired sessions, refresh tokens and sign-in counts are deleted; every day at 3 AM, accounts left unverified longer than `AUTH_UNVERIFIED_TTL` (7 days) are deleted, which frees their address, unless they have a booking or a session. Two days before, at 9 AM, clients are emailed a reminder with a new link, once (`AuthTasks`). Clients can sign in and book without verifying their email; everyone else must verify it first.

3. Open the API docs at `http://localhost:<API_PORT>/docs` (not served in production). To update the tables and fill them with fake data, send **POST /dev/seed** from there, or run `bun run db:seed`: accounts of every role, and businesses with their staff and services. Send it again for fresh data; accounts you created yourself are kept.

4. Start the API, from the repository root:

   ```sh
   bun run dev:api
   ```

## Scripts

From the repository root:

| Script                                              | What it does                                                                                                                                                                          |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `bun run dev`                                       | Starts every app in watch mode                                                                                                                                                        |
| `bun run dev:api`                                   | Starts only the API in watch mode                                                                                                                                                     |
| `bun run build`                                     | Type-checks every app and package                                                                                                                                                     |
| `bun run lint`                                      | Lints every app (oxlint, type-aware)                                                                                                                                                  |
| `bun run db:seed`                                   | Updates the tables (with `DATABASE_SYNC=true`) and fills them with fake accounts, businesses, staff and services (password `password123`, e.g. `owner@bookie.test`, or `enterprise@bookie.test` for several businesses); re-running replaces them and keeps other accounts. Also works when a new required column keeps the API from starting |
| `bun run db:admin <email> <first name> <last name>` | Creates an admin, in any environment, and asks for the password (or reads it from a pipe). Admins can't register, so this is how the first one is made; the tables must already exist |

From `apps/api`:

| Script                              | What it does                                                   |
| ----------------------------------- | -------------------------------------------------------------- |
| `bun run test` / `bun run test:e2e` | Runs the tests / the end-to-end tests (they need the database) |

The tests use their own database, `<your database>_test`. It's created and synced automatically when they start.

### Database schema

There are no migrations: with `DATABASE_SYNC=true` in `.env`, TypeORM updates the tables to match the entities (`apps/api/modules/**/*.entity.ts`) each time the API starts. Renaming or removing an entity property drops its column and the data in it. The API refuses to start with `DATABASE_SYNC=true` and `APP_ENV=production`.
