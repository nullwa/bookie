# Authentication & Access Control — Specification

> Source: YouTrack knowledge base, article BOO-A-3. Rewritten in the repository to match the decisions taken for the new API; copy it back to YouTrack once validated.

| | |
|---|---|
| **Project** | Bookie — multi-tenant booking platform |
| **Module** | Identity: authentication and access control |
| **Document type** | Functional and technical specification |
| **Version** | 2.0 (supersedes 1.0, written for the former `server/` application) |
| **Status** | Draft, pending validation |
| **Related documents** | [Functional Specification](01-functional-specification.md) · [System Design & Architecture](02-system-design-and-architecture.md) |

---

## 1. Introduction

### 1.1 Context

Bookie is a SaaS platform through which service businesses (salons, clinics, coaches...) manage their appointments, and through which their clients book online. Each business operates in an isolated workspace (multi-tenancy). Every interaction with the platform, apart from public browsing, depends on knowing **who** the user is and **what** they are allowed to do.

The Functional Specification states that *"all actors shall be required to authenticate prior to accessing the platform"* and that *"the system shall enforce role-based access control to ensure that each actor can only access functionalities and data aligned with their responsibilities"*. This document specifies how the identity module fulfils those requirements.

### 1.2 Purpose of the document

This document defines:

- the functional requirements of authentication and access control;
- the business rules that govern accounts, sessions and permissions;
- the use cases, with their nominal and alternative scenarios;
- the non-functional requirements, chiefly security;
- the technical design retained for the implementation in the NestJS API;
- the acceptance criteria against which the module will be validated.

It is intended for the developers of the module, for the reviewers of the project, and as the reference for its tests.

### 1.3 Scope

**In scope**

- Account creation with an email address and a password.
- Login, session renewal and logout.
- Email address verification.
- Password recovery and reset.
- Sign-in with a Google account (second delivery phase).
- Access control: public routes, platform roles and business roles.

**Out of scope** (covered by other modules or future versions)

- The management of businesses and of their staff (Organizations module); this document only defines how a user's membership of a business is checked.
- The sending infrastructure for emails (Notifications module); this document only defines which emails are sent and when.
- Fine-grained permissions ("abilities"), multi-factor authentication: see [§10 Future evolutions](#10-future-evolutions).

### 1.4 Definitions and acronyms

| Term | Definition |
|---|---|
| **Authentication** | Establishing the identity of the user making a request ("who are you?"). |
| **Authorization** | Deciding whether that user may perform the requested action ("what may you do?"). |
| **Access token** | Short-lived signed token (JWT) proving the user's identity on each request. |
| **Refresh token** | Long-lived random token used only to obtain a new access token. |
| **One-time token** | Random token sent by email, valid for a single use (email verification, password reset). |
| **JWT** | JSON Web Token: a signed, self-contained token (RFC 7519). |
| **httpOnly cookie** | Cookie that the browser sends automatically but that page scripts cannot read. |
| **Platform role** | Role of a user across the whole platform: `admin` or `user`. |
| **Business role** | Role of a user within the one business they work for: `owner`, `manager` or `staff`. |
| **Membership** | The link between a user and the business they work for, carrying their business role. |
| **Tenant** | A business and its isolated data. |
| **CSRF** | Cross-Site Request Forgery: an attack making a browser send an authenticated request without the user's intent. |

---

## 2. Overall description

### 2.1 Actors

| Actor | Description | Authentication |
|---|---|---|
| **Guest** | Unauthenticated visitor. Browses businesses and services, creates an account or signs in. | None |
| **Client** | User who books services. Any authenticated user can act as a client. | Required |
| **Business staff** | User who works for one business, with the business role `staff`, `manager` or `owner`. | Required |
| **Business owner** | Staff member with the business role `owner`: manages the business and its team. | Required |
| **Administrator** | Platform operator with the platform role `admin`: governs the platform across tenants. | Required |
| **Google** | External identity provider (OAuth 2.0), used for sign-in with a Google account. | — |
| **Email service** | External system delivering the verification and reset emails. | — |

### 2.2 Access model

Access rights combine two independent levels:

```
User
 ├── platform role ........ admin | user              (one per user)
 └── membership (0 or 1) .. business + business role  (owner | manager | staff)
```

- A **client** is a `user` with no membership.
- A **business staff member** is a `user` with exactly one membership; the business role decides what they may do inside that business.
- An **administrator** is an `admin`; they may also be a client.

### 2.3 Assumptions and constraints

| # | Assumption or constraint |
|---|---|
| AC-01 | The web application and the API are served from the same site (e.g. `bookie.tn` and `api.bookie.tn`), which allows `SameSite=Lax` cookies. |
| AC-02 | Communication is over HTTPS in staging and production. |
| AC-03 | The API runs on Bun with NestJS 12; data is stored in PostgreSQL through Drizzle ORM. |
| AC-04 | Request and response shapes are shared with the web application through the `@bookie/kit` package. |

### 2.4 Decisions to validate

The following points were decided provisionally during the redaction of this version and must be confirmed:

| # | Decision | Alternative considered |
|---|---|---|
| D-01 | Two-level access model: platform role (`admin`, `user`) and business role (`owner`, `manager`, `staff`). | A single role per user (`client`, `business-owner`, `business-staff`). |
| D-02 | Fine-grained permissions ("abilities") are postponed; access control uses roles only. | Two-gate abilities (`resource:action`) from the first version. |
| D-03 | An unverified account can sign in, but cannot create a booking or pay until its email is verified. | Verification required before the first sign-in. |
| D-04 | Sign-in with Google is delivered in a second phase. | Delivered with the first phase. |

---

## 3. Functional requirements

Priority: **M** = must have (phase 1), **S** = should have (phase 2).

### 3.1 Account

| ID | Requirement | Priority |
|---|---|---|
| FR-AUTH-01 | The system shall allow a guest to create an account with a first name, a last name, an email address and a password. | M |
| FR-AUTH-02 | The system shall sign the user in immediately after a successful registration. | M |
| FR-AUTH-03 | The system shall send an email verification link after registration. | M |
| FR-AUTH-04 | The system shall allow an authenticated user to retrieve their own profile and access rights. | M |

### 3.2 Session

| ID | Requirement | Priority |
|---|---|---|
| FR-AUTH-05 | The system shall allow a user to sign in with their email address and password. | M |
| FR-AUTH-06 | The system shall keep the user signed in for up to 30 days of inactivity without asking for the password again. | M |
| FR-AUTH-07 | The system shall renew the user's session transparently when the access token expires. | M |
| FR-AUTH-08 | The system shall allow a user to sign out, ending the current session. | M |
| FR-AUTH-09 | The system shall end every session of a user when their password is reset. | M |

### 3.3 Email verification

| ID | Requirement | Priority |
|---|---|---|
| FR-AUTH-10 | The system shall verify a user's email address when they open the link sent to it. | M |
| FR-AUTH-11 | The system shall allow a signed-in, unverified user to request a new verification link. | M |

### 3.4 Password recovery

| ID | Requirement | Priority |
|---|---|---|
| FR-AUTH-12 | The system shall allow a guest to request a password reset link by entering their email address. | M |
| FR-AUTH-13 | The system shall allow the user to choose a new password through that link. | M |

### 3.5 Sign-in with Google

| ID | Requirement | Priority |
|---|---|---|
| FR-AUTH-14 | The system shall allow a guest to sign in or register with a Google account. | S |
| FR-AUTH-15 | The system shall link a Google account to an existing account with the same verified email address, without creating a duplicate. | S |

### 3.6 Access control

| ID | Requirement | Priority |
|---|---|---|
| FR-AUTH-16 | The system shall reject any request to a protected resource that does not carry a valid session. | M |
| FR-AUTH-17 | The system shall restrict resources to given platform roles (e.g. administration to `admin`). | M |
| FR-AUTH-18 | The system shall restrict business resources to members of that business holding given business roles. | M |
| FR-AUTH-19 | The system shall never let a business member access the data of another business. | M |

---

## 4. Business rules

| ID | Rule |
|---|---|
| BR-AUTH-01 | An email address identifies exactly one account (case-insensitive). |
| BR-AUTH-02 | A password contains between 8 and 128 characters. |
| BR-AUTH-03 | Passwords are never stored or logged in clear text; only their hash is stored. |
| BR-AUTH-04 | A failed sign-in never reveals whether the email address exists ("Invalid email or password"). |
| BR-AUTH-05 | A password reset request receives the same answer whether or not the email address exists. |
| BR-AUTH-06 | An access token is valid for 15 minutes; a refresh token for 30 days. |
| BR-AUTH-07 | A refresh token can be used only once; each use issues a new one (rotation). |
| BR-AUTH-08 | If an already-used refresh token is presented again, every session derived from the same sign-in is revoked (theft detection). |
| BR-AUTH-09 | A verification link is valid for 24 hours; a reset link for 1 hour. Each can be used only once. |
| BR-AUTH-10 | Requesting a new verification or reset link invalidates the previous unused one. |
| BR-AUTH-11 | A user can belong to at most one business at a time. |
| BR-AUTH-12 | Every business has at least one member with the business role `owner`. |
| BR-AUTH-13 | An account whose email is not verified cannot create a booking or make a payment. |
| BR-AUTH-14 | A Google account is linked to an existing account only if Google reports the email address as verified. |
| BR-AUTH-15 | A deactivated account cannot sign in, and its existing sessions stop being renewed. |

---

## 5. Use cases

### UC-AUTH-01 — Register

| | |
|---|---|
| **Actor** | Guest |
| **Requirements** | FR-AUTH-01, FR-AUTH-02, FR-AUTH-03 |
| **Preconditions** | The guest is not signed in. |
| **Postconditions** | An account exists; the user is signed in; a verification email is sent. |

**Nominal scenario**

1. The guest submits their first name, last name, email address and password.
2. The system validates the input (BR-AUTH-02).
3. The system checks that the email address is not already used (BR-AUTH-01).
4. The system creates the account with the platform role `user`, its email unverified.
5. The system opens a session (UC-AUTH-02, steps 5 to 6).
6. The system sends a verification email, without delaying the response.

**Alternative and exception flows**

- 2a. Invalid input: the system answers `VALIDATION_FAILED` with the invalid fields.
- 3a. Email already used: the system answers `EMAIL_ALREADY_USED`.

### UC-AUTH-02 — Sign in

| | |
|---|---|
| **Actor** | Guest |
| **Requirements** | FR-AUTH-05 |
| **Preconditions** | The guest has an active account with a password. |
| **Postconditions** | A session is open: the access and refresh cookies are set. |

**Nominal scenario**

1. The guest submits their email address and password.
2. The system finds the account by email.
3. The system verifies the password against its hash.
4. The system checks that the account is active (BR-AUTH-15).
5. The system issues an access token and a refresh token, and sets them as cookies.
6. The system returns the user's profile and access rights.

**Alternative and exception flows**

- 2a / 3a. Unknown email or wrong password: the system answers `INVALID_CREDENTIALS`, identically in both cases (BR-AUTH-04).
- 4a. Deactivated account: the system answers `FORBIDDEN`.
- 1a. Too many attempts from the same address: the system answers `TOO_MANY_REQUESTS`.

### UC-AUTH-03 — Renew the session

| | |
|---|---|
| **Actor** | Web application (on behalf of a signed-in user) |
| **Requirements** | FR-AUTH-06, FR-AUTH-07 |
| **Preconditions** | The access token has expired; the browser holds a refresh cookie. |
| **Postconditions** | New access and refresh cookies are set; the old refresh token is revoked. |

**Nominal scenario**

1. A request fails with `SESSION_EXPIRED`.
2. The web application calls the renewal endpoint; the browser sends the refresh cookie.
3. The system finds the refresh token by its hash and checks that it is neither expired nor revoked.
4. The system revokes it and issues a new pair of tokens (BR-AUTH-07).
5. The web application repeats the failed request.

**Alternative and exception flows**

- 3a. Missing, expired or unknown token: the system answers `UNAUTHORIZED`; the web application shows the sign-in page.
- 3b. Token already used: the system revokes every token of the same family (BR-AUTH-08) and answers `UNAUTHORIZED`.

### UC-AUTH-04 — Sign out

| | |
|---|---|
| **Actor** | Signed-in user |
| **Requirements** | FR-AUTH-08 |
| **Postconditions** | The refresh token is revoked; both cookies are cleared. |

**Nominal scenario**

1. The user signs out; the browser sends the refresh cookie.
2. The system revokes the refresh token and clears both cookies.

The operation succeeds even if the session has already expired, so the user is never stuck signed in.

### UC-AUTH-05 — Verify the email address

| | |
|---|---|
| **Actor** | User (from the link in the email) |
| **Requirements** | FR-AUTH-10, FR-AUTH-11 |
| **Preconditions** | A verification email was sent. |
| **Postconditions** | The account's email is marked verified; the link can no longer be used. |

**Nominal scenario**

1. The user opens the link; the web application sends its token to the API.
2. The system finds the token by its hash, of type `email_verification`, unused and unexpired.
3. The system marks the email as verified and the token as used.

**Alternative and exception flows**

- 2a. Unknown, used or expired token: the system answers `INVALID_TOKEN`; the web application offers to send a new link (FR-AUTH-11).

### UC-AUTH-06 — Recover the password

| | |
|---|---|
| **Actor** | Guest |
| **Requirements** | FR-AUTH-12, FR-AUTH-13, FR-AUTH-09 |
| **Postconditions** | The password is changed; every session of the user is ended. |

**Nominal scenario**

1. The guest enters their email address.
2. The system answers that a link has been sent if the account exists (BR-AUTH-05).
3. If the account exists, the system creates a reset token (BR-AUTH-09, BR-AUTH-10) and emails the link.
4. The user opens the link and submits a new password.
5. The system checks the token, stores the new password hash and marks the token as used.
6. The system revokes every refresh token of the user (FR-AUTH-09).

**Alternative and exception flows**

- 5a. Unknown, used or expired token: the system answers `INVALID_TOKEN`.
- 5b. Invalid password: the system answers `VALIDATION_FAILED`.

### UC-AUTH-07 — Sign in with Google (phase 2)

| | |
|---|---|
| **Actors** | Guest, Google |
| **Requirements** | FR-AUTH-14, FR-AUTH-15 |
| **Postconditions** | A session is open; the user is redirected to the web application. |

**Nominal scenario**

1. The guest chooses "Continue with Google"; the system redirects them to Google with a `state` and a PKCE challenge.
2. The guest consents; Google redirects back to the API with an authorization code.
3. The system checks the `state`, exchanges the code and reads the Google profile.
4. The system finds the account by Google identifier; otherwise by verified email, then links it (BR-AUTH-14); otherwise creates one, its email already verified.
5. The system opens a session (UC-AUTH-02, step 5) and redirects to the web application.

**Alternative and exception flows**

- 3a. Invalid `state`, or consent refused: the system redirects to the web application's sign-in page with an error.
- 4a. The email exists but Google does not report it as verified: no link is made; the system redirects with an error asking the user to sign in with their password.

### UC-AUTH-08 — Access a protected resource

| | |
|---|---|
| **Actor** | Any user |
| **Requirements** | FR-AUTH-16 to FR-AUTH-19 |

**Nominal scenario**

1. The browser sends the request with the access cookie.
2. If the route is public, the system serves it.
3. Otherwise the system verifies the access token's signature and expiry.
4. If the route requires platform roles, the system checks the user's role.
5. If the route requires business roles, the system checks that the user is a member of the business concerned, with one of those roles.
6. The system serves the request.

**Exception flows**

- 3a. Missing token: `UNAUTHORIZED`. Expired token: `SESSION_EXPIRED` (the web application then runs UC-AUTH-03).
- 4a / 5a. Insufficient rights, or another business's data: `FORBIDDEN`.

---

## 6. Non-functional requirements

| ID | Category | Requirement |
|---|---|---|
| NFR-AUTH-01 | Security | Passwords are hashed with argon2id. |
| NFR-AUTH-02 | Security | Tokens are carried only in `HttpOnly` cookies, never in responses read by scripts or in URLs (except the one-time links). |
| NFR-AUTH-03 | Security | Cookies are `Secure` outside development and `SameSite=Lax`. |
| NFR-AUTH-04 | Security | Refresh tokens and one-time tokens are stored only as SHA-256 hashes. |
| NFR-AUTH-05 | Security | The sign-in, registration and password-recovery endpoints are rate-limited per client address. |
| NFR-AUTH-06 | Security | Error responses never expose internal details (stack traces, SQL, token contents). |
| NFR-AUTH-07 | Performance | Checking an access token requires no database query. |
| NFR-AUTH-08 | Performance | Sign-in answers in under 500 ms (95th percentile), password hashing included. |
| NFR-AUTH-09 | Maintainability | Request and response shapes are defined once, in `@bookie/kit`, and shared with the web application. |
| NFR-AUTH-10 | Maintainability | Every use case is covered by an automated end-to-end test. |
| NFR-AUTH-11 | Usability | Error messages are understandable by a non-technical user; each carries a stable code the web application can act on. |

---

## 7. Technical design

### 7.1 Request pipeline

Every request crosses the same checks, in order:

```
┌──────────────────────────────────────────────────────────────┐
│                        Incoming request                       │
└──────────────────────────────┬───────────────────────────────┘
                               ▼
┌──────────────────────────────────────────────────────────────┐
│ 1. Rate limiting (ThrottlerGuard)                             │
│    over the limit → 429 TOO_MANY_REQUESTS                     │
└──────────────────────────────┬───────────────────────────────┘
                               ▼
┌──────────────────────────────────────────────────────────────┐
│ 2. Authentication (AuthGuard, global)                         │
│    @Public() route → skip steps 2 to 4                        │
│    read the access cookie → verify signature and expiry       │
│    missing → 401 UNAUTHORIZED · expired → 401 SESSION_EXPIRED │
│    valid → request.user = { id, role, membership }            │
└──────────────────────────────┬───────────────────────────────┘
                               ▼
┌──────────────────────────────────────────────────────────────┐
│ 3. Platform role (RolesGuard)                                 │
│    @Roles('admin') present and role not listed → 403          │
└──────────────────────────────┬───────────────────────────────┘
                               ▼
┌──────────────────────────────────────────────────────────────┐
│ 4. Business role (BusinessRolesGuard)                         │
│    @BusinessRoles('owner', 'manager') present:                │
│    no membership, other business, or role not listed → 403   │
└──────────────────────────────┬───────────────────────────────┘
                               ▼
┌──────────────────────────────────────────────────────────────┐
│ 5. Validation (ZodValidationPipe) → 400 VALIDATION_FAILED     │
└──────────────────────────────┬───────────────────────────────┘
                               ▼
                         Route handler
```

Authentication (step 2) and authorization (steps 3 and 4) are separate guards: a route can require a platform role, a business role, both or neither.

### 7.2 Technology choices

| Concern | Choice | Justification |
|---|---|---|
| Token signing and verification | `@nestjs/jwt` (HS256) | Integrated with Nest's dependency injection; no Passport layer is needed to read a cookie and verify a signature. |
| Password hashing | `Bun.password` (argon2id) | Built into the Bun runtime: no native module to compile; argon2id is the current OWASP recommendation. |
| Random tokens | `crypto.getRandomValues` (32 bytes) | Cryptographically secure, built in. |
| Cookies | `cookie-parser` | Reads cookies into `request.cookies`. |
| Google OAuth 2.0 | `arctic` | Small OAuth client with PKCE and `state` support, without Passport. |
| Validation | Zod schemas from `@bookie/kit` + `createZodDto` | Same schemas validate the API's input and the web application's forms. |
| Rate limiting | `@nestjs/throttler` | Already in place globally; stricter limits per route with `@Throttle()`. |
| Email | Notifications module (provider to be chosen) | Kept out of this module: the identity module only asks for an email to be sent. |

> **Why not Passport?** Version 1.0 used Passport's JWT strategy. With tokens in cookies, the strategy reduces to reading one cookie and calling `jwtService.verifyAsync()`, which a guard of a few lines does more transparently. Passport's remaining value, the OAuth redirect lifecycle, is covered by `arctic`.

### 7.3 Tokens and cookies

| Token | Content | Lifetime | Storage on the client | Storage on the server |
|---|---|---|---|---|
| Access | JWT: `sub` (user id), `role`, `membership` (`businessId`, `role`) or `null`, `iat`, `exp` | 15 min (`AUTH_ACCESS_TTL`) | Cookie `bookie_access` — `HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/` | None (stateless) |
| Refresh | 32 random bytes | 30 days (`AUTH_REFRESH_TTL`) | Cookie `bookie_refresh` — `HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/auth` | SHA-256 hash in `refresh_tokens` |
| Email verification | 32 random bytes, in the link | 24 h (`AUTH_VERIFY_TTL`) | — | SHA-256 hash in `auth_tokens` |
| Password reset | 32 random bytes, in the link | 1 h (`AUTH_RESET_TTL`) | — | SHA-256 hash in `auth_tokens` |

**Access token payload**

```json
{
  "sub": "0b8f5c3e-6a1d-4f7e-9c2a-1d3e5f7a9b0c",
  "role": "user",
  "membership": { "businessId": "7c1e2d3f-...", "role": "manager" },
  "iat": 1797552000,
  "exp": 1797552900
}
```

The refresh cookie is limited to `Path=/auth`, so the browser sends it only to the renewal and sign-out endpoints. Because the access token carries the role and membership, a change of rights takes effect at the next renewal, within 15 minutes at most.

### 7.4 Data model

```
users
├── id                uuid, primary key
├── email             text, unique (case-insensitive)
├── password_hash     text, nullable        (null for Google-only accounts)
├── first_name        text
├── last_name         text
├── role              enum('admin', 'user'), default 'user'
├── google_id         text, unique, nullable
├── avatar_url        text, nullable
├── email_verified_at timestamptz, nullable
├── is_active         boolean, default true
├── created_at        timestamptz
└── updated_at        timestamptz

business_members                      (owned by the Organizations module)
├── user_id           uuid → users.id, unique   (BR-AUTH-11: one business per user)
├── business_id       uuid → businesses.id
├── role              enum('owner', 'manager', 'staff')
└── created_at        timestamptz

refresh_tokens
├── id                uuid, primary key
├── user_id           uuid → users.id
├── family_id         uuid                  (shared by all tokens from one sign-in)
├── token_hash        text, unique
├── expires_at        timestamptz
├── revoked_at        timestamptz, nullable
└── created_at        timestamptz

auth_tokens
├── id                uuid, primary key
├── user_id           uuid → users.id
├── type              enum('email_verification', 'password_reset')
├── token_hash        text, unique
├── expires_at        timestamptz
├── used_at           timestamptz, nullable
└── created_at        timestamptz
```

### 7.5 API endpoints

All responses follow the `ApiResponse` format of `@bookie/kit`: `{ success: true, data }` or `{ success: false, error }`.

| Method | Path | Access | Use case | Description |
|---|---|---|---|---|
| `POST` | `/auth/register` | Public | UC-AUTH-01 | Creates the account, opens a session, sends the verification email |
| `POST` | `/auth/login` | Public | UC-AUTH-02 | Opens a session |
| `POST` | `/auth/refresh` | Refresh cookie | UC-AUTH-03 | Renews the session (rotation) |
| `POST` | `/auth/logout` | Refresh cookie | UC-AUTH-04 | Ends the session, clears the cookies |
| `GET` | `/auth/me` | Signed in | — | Returns the user's profile and access rights |
| `POST` | `/auth/email/verification` | Signed in | UC-AUTH-05 | Sends a new verification link |
| `POST` | `/auth/email/verify` | Public (token in body) | UC-AUTH-05 | Verifies the email address |
| `POST` | `/auth/password/forgot` | Public | UC-AUTH-06 | Sends a reset link if the account exists |
| `POST` | `/auth/password/reset` | Public (token in body) | UC-AUTH-06 | Sets the new password, ends every session |
| `GET` | `/auth/google` | Public | UC-AUTH-07 | Redirects to Google |
| `GET` | `/auth/google/callback` | Public | UC-AUTH-07 | Completes the Google sign-in, redirects to the web application |

### 7.6 Error codes

Codes added to `API_ERRORS` in `@bookie/kit` for this module, in addition to the general ones (`VALIDATION_FAILED`, `UNAUTHORIZED`, `FORBIDDEN`, `TOO_MANY_REQUESTS`):

| Code | Status | Default message | Raised when |
|---|---|---|---|
| `INVALID_CREDENTIALS` | 401 | Invalid email or password. | Unknown email or wrong password (BR-AUTH-04) |
| `SESSION_EXPIRED` | 401 | Your session has expired. | Access token expired: the web application renews the session |
| `EMAIL_ALREADY_USED` | 409 | An account already exists with this email. | Registration with a used email |
| `EMAIL_NOT_VERIFIED` | 403 | Verify your email address to continue. | Booking or payment by an unverified account (BR-AUTH-13) |
| `INVALID_TOKEN` | 400 | This link is invalid or has expired. | Unknown, used or expired verification or reset token |

### 7.7 Configuration

Environment variables, validated at startup in `apps/api/config/env.config.ts`:

| Variable | Default | Description |
|---|---|---|
| `AUTH_JWT_SECRET` | — (required) | Secret signing the access tokens; at least 32 random characters |
| `AUTH_ACCESS_TTL` | `15m` | Lifetime of an access token |
| `AUTH_REFRESH_TTL` | `30d` | Lifetime of a refresh token |
| `AUTH_VERIFY_TTL` | `24h` | Lifetime of an email verification link |
| `AUTH_RESET_TTL` | `1h` | Lifetime of a password reset link |
| `AUTH_COOKIE_DOMAIN` | — | Cookie domain in staging and production (e.g. `.bookie.tn`) |
| `WEB_URL` | `http://localhost:3000` | Web application address, used in email links and redirects |
| `GOOGLE_CLIENT_ID` | — (phase 2) | Google OAuth client identifier |
| `GOOGLE_CLIENT_SECRET` | — (phase 2) | Google OAuth client secret |
| `GOOGLE_CALLBACK_URL` | — (phase 2) | e.g. `https://api.bookie.tn/auth/google/callback` |

### 7.8 Code organisation

```
apps/api/
├── common/
│   ├── decorators/
│   │   ├── public.decorator.ts          # @Public()
│   │   ├── roles.decorator.ts           # @Roles(...platformRoles)
│   │   ├── business-roles.decorator.ts  # @BusinessRoles(...businessRoles)
│   │   └── current-user.decorator.ts    # @CurrentUser()
│   └── guards/
│       ├── auth.guard.ts                # access cookie → request.user (global)
│       ├── roles.guard.ts               # platform roles (global)
│       └── business-roles.guard.ts      # business roles (global)
└── modules/identity/
    ├── identity.module.ts
    ├── auth.controller.ts
    ├── auth.service.ts                  # register, login, refresh, logout
    ├── password.service.ts              # forgot, reset
    ├── email-verification.service.ts
    ├── google.service.ts                # phase 2
    ├── tokens.service.ts                # access JWT, refresh and one-time tokens
    ├── dto/auth.dto.ts                  # one-line DTOs from the kit schemas
    └── infrastructure/
        ├── user.table.ts
        ├── refresh-token.table.ts
        └── auth-token.table.ts

packages/kit/
├── schemas/auth.schema.ts               # registerSchema, loginSchema, ...
└── constants/api-error.constant.ts      # + the codes of §7.6
```

---

## 8. Security analysis

| Threat | Mitigation |
|---|---|
| Theft of a token by a malicious script (XSS) | Tokens live only in `HttpOnly` cookies, unreadable by scripts (NFR-AUTH-02). |
| Forged request from another site (CSRF) | `SameSite=Lax` cookies; every state-changing endpoint uses `POST`, `PATCH` or `DELETE`; CORS limited to the web application's origin. |
| Password guessing (brute force) | Rate limiting on sign-in (NFR-AUTH-05); argon2id makes each attempt costly. |
| Discovery of registered emails (enumeration) | Identical answers for unknown emails at sign-in and password recovery (BR-AUTH-04, BR-AUTH-05). Registration necessarily reveals a used email; it is rate-limited. |
| Theft of a refresh token | Rotation and reuse detection revoke the whole family (BR-AUTH-07, BR-AUTH-08). |
| Database leak | Passwords hashed with argon2id; refresh and one-time tokens stored as hashes only (NFR-AUTH-04). |
| Replay of a reset link | Single use, 1-hour lifetime, invalidated by a newer request (BR-AUTH-09, BR-AUTH-10). |
| Session kept after a password change | Every refresh token revoked on reset (FR-AUTH-09). |
| Account takeover through Google | Linking only to a Google-verified email (BR-AUTH-14). |
| Access to another business's data | Business-role guard checks the membership's business on every business route (FR-AUTH-19). |

---

## 9. Acceptance criteria

The module is accepted when the following tests pass, automated end to end against a dedicated test database:

| # | Criterion | Covers |
|---|---|---|
| AT-01 | Registration with valid data creates the account, sets both cookies and returns the profile. | UC-AUTH-01 |
| AT-02 | Registration with a used email answers `EMAIL_ALREADY_USED` (409). | BR-AUTH-01 |
| AT-03 | Sign-in with a wrong password and with an unknown email give identical answers (`INVALID_CREDENTIALS`). | BR-AUTH-04 |
| AT-04 | No response body ever contains a token or a password hash. | NFR-AUTH-02, BR-AUTH-03 |
| AT-05 | A protected route answers `SESSION_EXPIRED` with an expired access token, and succeeds after a renewal. | UC-AUTH-03 |
| AT-06 | Reusing a refresh token revokes its family: the newer token is rejected too. | BR-AUTH-08 |
| AT-07 | After sign-out, the refresh token can no longer renew the session. | UC-AUTH-04 |
| AT-08 | A verification link works once, and is rejected the second time (`INVALID_TOKEN`). | BR-AUTH-09 |
| AT-09 | Password recovery answers identically for known and unknown emails. | BR-AUTH-05 |
| AT-10 | After a password reset, previous refresh tokens are rejected. | FR-AUTH-09 |
| AT-11 | A `staff` member is refused (`FORBIDDEN`) on a route restricted to `owner` and `manager`. | FR-AUTH-18 |
| AT-12 | A member of business A is refused on a route of business B. | FR-AUTH-19 |
| AT-13 | The 6th sign-in attempt within a minute from one address answers `TOO_MANY_REQUESTS`. | NFR-AUTH-05 |

---

## 10. Future evolutions

| Evolution | Description |
|---|---|
| Fine-grained permissions | "Abilities" in the form `resource:action` (e.g. `reports:export`), granted per user within the limits of their role, for businesses needing finer control than `owner` / `manager` / `staff`. |
| Multi-factor authentication | A second factor (authenticator application) for administrators and business owners. |
| Session management | A page listing the user's open sessions (devices), with the ability to end each one. |
| Shared rate-limit storage | Moving rate-limit counters to Redis when the API runs on several instances. |
| Other identity providers | Sign-in with Apple or Facebook, on the same model as Google. |
