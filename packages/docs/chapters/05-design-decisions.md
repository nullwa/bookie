# Chapter 5: Design decisions

This chapter records the decisions that shape Bookie, with their reasons and consequences. All of them were made in December 2026. When a decision replaced an earlier one, the entry says so.

Read the relevant entry before changing something it covers. When a decision changes, update its entry.

## 5.1 Platform

### D-01: One repository with a shared package

The API, the web application and what they share live in one repository. Shared code goes in `@bookie/kit`: types, constants, Zod schemas and email templates.

- **Reason.** The web application must reuse the types, validation rules and error codes of the API rather than copy them.
- **Consequences.** Types are declared in the kit, not in the API; the environment type is the exception. The kit has no build step and is imported as TypeScript, so the web application will have to compile it.

### D-02: The API runs from source

Bun runs `main.ts` directly in every environment. `bun run build` only checks the types.

- **Reason.** The API imports its files through the `@/` alias. `bun build` compiled files reached that way with the wrong kind of decorators, which broke dependency injection, and `tsc` does not rewrite the alias in its output. Running the sources handles both.
- **Consequences.** There is no `dist` folder. The `tsconfig.json` of the API extends its preset by relative path, because Bun does not resolve the package name there.

### D-03: PostgreSQL, installed natively

- **Replaces.** MySQL, which the previous version used.
- **Reason.** Double bookings had to be impossible in the database, not only in the code. Exclusion constraints provide that. Docker was ruled out for lack of memory on the development machine.
- **Consequences.** Development and tests need a local PostgreSQL server with the right to create databases and extensions.

### D-04: TypeORM for data access

- **Replaces.** Drizzle, set up earlier the same day. Drizzle was recommended for its type inference; the project owner chose TypeORM, which the previous version used.
- **Consequences.** Entities are classes, and rules such as hashing a password live in them. Queries written with the query builder are checked less strictly by the compiler.

### D-05: Tables synchronized from the entities

With `DATABASE_SYNC=true`, TypeORM updates the tables when the API starts. There are no migrations.

- **Replaces.** Migrations, which were set up and then removed.
- **Reason.** The previous version worked this way, and there is no production data to protect yet.
- **Consequences.** Renaming a property drops its column and data. Production refuses the setting, so migrations must exist before the first deployment.

### D-06: Zod schemas, exposed as classes

A request body is a Zod schema in the kit, with a one-line class: `class LoginDto extends createZodDto(loginSchema) {}`. A global pipe validates it.

- **Reason.** NestJS only knows the type of a parameter when it is a class. The alternatives were to name the schema on every route, where forgetting it would skip validation, or to adopt oRPC.
- **Consequences.** A route that uses the class is validated without further work. Request shapes are always named `…Dto`.

### D-07: One format for answers and errors

Every JSON answer is `{ success: true, data }` or `{ success: false, error }`. Error codes, statuses and default messages are in one table of the kit, `API_ERRORS`.

- **Reason.** The web application must be able to rely on a code rather than on a sentence.
- **Consequences.** Adding an error means adding one entry. PostgreSQL errors are translated to the same codes by the same filter.

### D-08: An internal API, without versions

- **Reason.** Only Bookie's own applications call it.
- **Consequences.** Routes have no `/v1` prefix. Opening the API to third parties would require this decision to be reviewed.

## 5.2 Accounts and access

### D-09: Passport with bearer tokens

Sign-in answers with an access token and a refresh token in its body. The client sends the first as `Authorization: Bearer`.

- **Replaces.** Tokens in httpOnly cookies, with a hand-written guard.
- **Reason.** The project owner asked for Passport and JWT, as in the previous version, with less code.
- **Consequences.** The API sets no sign-in cookie. The web application is responsible for storing the tokens safely. Only two short-lived cookies exist, for Google sign-in.

### D-10: Sessions that end at once

Each sign-in creates a session, and every request reads the account and its session from the database.

- **Replaces.** Trusting an access token until it expires, up to 15 minutes.
- **Reason.** A deactivated person had to lose access immediately.
- **Consequences.** One more query per request. In return, roles and abilities are always current. A refresh token used twice ends its session, except within 30 seconds, so that two open tabs are not taken for a theft.

### D-11: Google sign-in by redirection

- **Replaces.** Verifying a Google token sent by the web application.
- **Reason.** The project owner wanted Google to use Passport like the rest.
- **Consequences.** The API answers a browser redirection and cannot return JSON. It passes a refresh token in the URL fragment, valid for two minutes and once only, which the web application exchanges. The `state` and PKCE verifier are kept in a cookie, so no server-side session store is needed.

### D-12: Five roles, one business per staff member

The roles are administrator, owner, manager, staff and client. Managers and staff belong to one business. A role gives abilities, stored on the account.

- **Consequences.** A route checks a role or an ability; the service checks that the user belongs to the business. Both are needed.

### D-13: The business creates its staff accounts

The owner or a manager creates the account, with an address such as `grace@salon-yasmine.bookie`.

- **Replaces.** Invitations by email.
- **Reason.** A staff account exists only while the person works there, so its address need not be real, and it is deactivated or deleted when they leave.
- **Consequences.** These addresses receive no email, and the business replaces forgotten passwords. The business's part of the address never changes, even if the business is renamed.

### D-14: Several businesses on the enterprise plan

- **Replaces.** One business per owner, decided the day before.
- **Consequences.** The plan is on the account and an administrator sets it. An owner moved to a lower plan keeps their businesses. Nothing charges for a plan yet.

### D-15: Clients can book before verifying their email

- **Reason.** Being signed in is enough to book. Owners must still verify.
- **Consequences.** A phone number is required instead, so the business can reach the client. Unverified accounts without a booking or a session are deleted after seven days, and clients are reminded before.

## 5.3 Availability and bookings

### D-16: Availability belongs to the business

A person is available when the business is open, unless their time is blocked or booked. Nobody has personal weekly hours.

- **Replaces.** A design with opening hours, days off and availability as three modules, and hours for each person.
- **Reason.** The three share the same logic. The business sets when it is open, and the bookings and blocked times say who is busy.
- **Consequences.** One module and one table, `availabilities`, hold both opening hours and blocked times. A person who works part-time is described by weekly blocked times.

### D-17: Free times and statuses are computed

- **Reason.** A stored list of free times, or a stored status, could contradict the calendar.
- **Consequences.** A change of schedule is visible at once, and a booking is `completed` when it ends without a task to update it.

### D-18: A lock and a constraint against double bookings

Operations that take a time lock the team of the business first. Exclusion constraints then refuse any overlap for a person or a resource.

- **Reason.** The lock gives correct answers and allows rules about the whole team, which a constraint cannot express. The constraint holds even if the code is wrong.
- **Consequences.** The lock is on the accounts of the team, not on the business, because an owner with two businesses has one calendar. Bookings of one business are saved one after the other.

### D-19: Generic resources, with types kept by administrators

- **Replaces.** Tables only, then a fixed list of types.
- **Reason.** The same logic applies to a table, a room or a court, and each business defines what it has.
- **Consequences.** An owner can suggest a type, which nobody can use until an administrator approves it. A person is a kind of resource in principle, but stays separate in the code because staff have accounts. The customer gives a number of guests, and the platform picks the smallest resource that fits.

### D-20: A booking can be left open

A customer who chooses nobody gets a booking without a person. Someone on the team takes it, or is given it.

- **Reason.** The team organizes itself, but must never accept more than it can do.
- **Consequences.** The booking holds the time of someone who can perform it, and that person can change. Two hours before the start, it goes to whoever holds it. A team of six takes six bookings at once and no more. The owner counts only when working alone or when named on the service.

### D-21: The business approves its bookings

A booking made by a client stays `pending` until someone at the business confirms it. An owner can switch to automatic approval.

- **Replaces.** Automatic confirmation after one hour.
- **Consequences.** The time is held meanwhile, and never released automatically. The owner is reminded, and the customer is told two hours before the start if nobody has confirmed.

### D-22: A change of calendar never cancels a booking

Blocking a time, changing the hours, deactivating someone or changing who performs a service is always accepted. The answer lists the bookings affected.

- **Reason.** The business decides what to do with each customer. Earlier, each of these actions behaved differently.
- **Consequences.** Bookings nobody has taken move to someone else when possible. The others wait for the business.

### D-23: One client account for every business

When staff book for someone unknown, the platform creates a placeholder from their phone number. Whoever registers with that number receives its bookings.

- **Reason.** A customer must see all of their bookings, including those made for them.
- **Consequences.** The number is not verified, since there are no SMS. This risk was accepted: anyone could register with another person's number and see the bookings of that placeholder. Existing accounts cannot be taken over this way.

### D-24: Limits for clients, freedom for the business

A client moves or cancels up to a notice, two hours by default, and can always cancel within ten minutes of booking. The business can book at any time, even when closed, but not over a blocked time.

- **Replaces.** The same limits for every business.
- **Consequences.** Each owner sets the notice, how far ahead clients book, how many bookings they hold and the approval. A booking keeps the notice it was made with.

### D-25: History is kept

- **Reason.** Deleting a service or a person used to delete their past bookings, and changing a price changed what old bookings appeared to cost.
- **Consequences.** Anything with bookings is hidden instead of removed, and the price is copied into the booking. An account with bookings to come cannot be deleted.

## 5.4 Operations

### D-26: Customers are emailed, the business is not flooded

- **Reason.** An email to the business for each booking was refused. Customers are told about theirs.
- **Consequences.** The owner gets one email that lists every booking to approve. Staff get none, since they have no inbox.

### D-27: Pictures stored on the server

- **Consequences.** Object storage remains possible later without changing the routes. Until then, the folder must survive deployments and be backed up. Several instances would need to share it.

### D-28: A paused business is deleted after 30 days

- **Consequences.** The owner is warned seven days and one day before. The business is kept as long as it has bookings to come.

## 5.5 Web

### D-29: The website and the dashboard are separate applications

`apps/www` holds only the public website. The dashboard will be another application.

- **Replaces.** One web application, `apps/client`, for everything.
- **Consequences.** What both need goes in `@bookie/kit` or `@bookie/ui`.

### D-30: French first, then Arabic and English

Each language has its own address: `/fr`, `/ar` and `/en`. `/` leads to French, the default. Arabic is read from right to left.

- **Consequences.** Every text is in `apps/www/i18n`, never in a component. French sets the shape, so a text missing from another language fails the type check. Styles use logical sides (start and end) so that Arabic mirrors the page.

### D-31: React Router instead of Next.js

The website is a React application made with React Router and Vite. The build writes the page of each language as HTML, and there is no server.

- **Replaces.** Next.js, where server and client components read the texts in two different ways.
- **Consequences.** Every component reads the texts with `useT`. Any host of static files can serve the website, and has to answer `/` and unknown addresses with `index.html`. An unknown address then shows its message with the status `200` unless the host sets `404`. Photos are served as they are, without resizing.

### D-32: Product screens drawn as SVG images

The product screens of the website that can't be used are SVG images. A command, `bun run pictures` in `apps/www`, draws them from the real components.

- **Replaces.** The components themselves, placed in the page and made inactive.
- **Consequences.** The page is lighter, and the screens still look like the product. The command has to run again after a change to a screen, its texts or `@bookie/ui`. It needs Chrome or Edge.

---

[← Chapter 4](04-architecture.md) · [Contents](../README.md) · [Chapter 6 →](06-data-model.md)
