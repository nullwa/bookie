# Chapter 4 — Sprint 1: Foundations and authentication

## Introduction

The first sprint lays the technical foundations every later feature relies on — the monorepo, the database, the uniform handling of requests, responses and errors — and delivers secure authentication. Its detailed specification is the [Authentication & Access Control specification](../knowledge-base/03-authentication-system.md) of the knowledge base; this chapter summarizes it and reports on its realization.

**Sprint goal:** *a secure platform on which users can sign up, sign in and stay signed in, built on a foundation that guarantees uniform, validated and safe exchanges.*

**Duration:** 3 weeks.

## 4.1 Sprint backlog

| Story | Task | Estimate (h) |
|---|---|:---:|
| US-01 Monorepo and database | Set up the Bun workspaces, Turborepo, shared TypeScript configurations | 4 |
| | Set up the NestJS API running directly on Bun | 4 |
| | Install PostgreSQL, configure Drizzle ORM and drizzle-kit migrations | 6 |
| | Validate environment variables at startup with Zod | 2 |
| US-02 Uniform exchanges | Create the `@bookie/kit` package: response envelope, error codes | 4 |
| | Response interceptor wrapping every success | 2 |
| | Exception filter formatting every error, including database errors | 6 |
| | Zod validation pipe and `createZodDto` | 4 |
| | Security headers (helmet), CORS, rate limiting | 3 |
| | End-to-end tests of the HTTP layer | 4 |
| US-03 Registration | Users table and migration | 3 |
| | Registration endpoint, password hashing | 5 |
| US-04 Sessions | Access and refresh tokens, cookies, rotation and reuse detection | 10 |
| | Global authentication guard, `@Public()`, `@CurrentUser()` | 4 |
| | Platform roles guard, `@Roles()` | 3 |
| US-05 Email and password | One-time tokens, email verification, password recovery | 8 |
| US-06 Google | OAuth 2.0 with PKCE, account linking | 8 |
| All | End-to-end tests of the authentication use cases | 10 |

## 4.2 Analysis

### 4.2.1 Use case diagram of the sprint

```mermaid
flowchart LR
    guest([Guest])
    user([Signed-in user])
    google([Google])
    mail([Email service])

    subgraph Identity
        r((Register))
        l((Sign in))
        g((Sign in with Google))
        f((Recover password))
        v((Verify email))
        s((Renew session))
        o((Sign out))
        m((View own profile))
    end

    guest --> r
    guest --> l
    guest --> g
    guest --> f
    user --> v
    user --> s
    user --> o
    user --> m
    g --- google
    r --- mail
    f --- mail
```

*Figure 4.1 — Use case diagram of Sprint 1.*

### 4.2.2 Textual description: "Sign in"

| | |
|---|---|
| **Actor** | Guest |
| **Precondition** | The guest has an active account with a password. |
| **Postcondition** | A session is open: the access and refresh cookies are set. |
| **Nominal scenario** | 1. The guest enters their email and password. 2. The system finds the account and verifies the password against its hash. 3. The system issues an access token (15 min) and a refresh token (30 days) as `HttpOnly` cookies. 4. The system returns the user's profile and access rights. |
| **Alternatives** | Unknown email or wrong password: `INVALID_CREDENTIALS`, identical in both cases. Deactivated account: `FORBIDDEN`. Too many attempts: `TOO_MANY_REQUESTS`. |

The other use cases of the sprint are described in [§5 of the specification](../knowledge-base/03-authentication-system.md#5-use-cases).

## 4.3 Design

### 4.3.1 Sequence diagram: sign in

```mermaid
sequenceDiagram
    actor G as Guest
    participant W as Web application
    participant A as AuthController
    participant S as AuthService
    participant T as TokensService
    participant DB as PostgreSQL

    G->>W: email, password
    W->>A: POST /auth/login
    Note over A: ThrottlerGuard, ZodValidationPipe (loginSchema)
    A->>S: login(email, password)
    S->>DB: find user by email
    DB-->>S: user or nothing
    alt unknown email or wrong password
        S-->>A: ApiException(INVALID_CREDENTIALS)
        A-->>W: 401 { success: false, error }
    else valid
        S->>T: issue session(user)
        T->>DB: insert refresh token hash
        T-->>S: access JWT, refresh token
        S-->>A: user, tokens
        A-->>W: 200 { success: true, data: user }<br/>Set-Cookie: bookie_access, bookie_refresh
    end
    W-->>G: dashboard
```

*Figure 4.2 — Sequence diagram of "Sign in".*

### 4.3.2 Sequence diagram: session renewal with rotation

```mermaid
sequenceDiagram
    participant W as Web application
    participant A as AuthController
    participant T as TokensService
    participant DB as PostgreSQL

    W->>A: GET /bookings (expired access cookie)
    A-->>W: 401 SESSION_EXPIRED
    W->>A: POST /auth/refresh (refresh cookie)
    A->>T: rotate(refresh token)
    T->>DB: find token by hash
    alt token unknown or expired
        T-->>W: 401 UNAUTHORIZED → sign-in page
    else token already revoked (reuse = theft)
        T->>DB: revoke the whole token family
        T-->>W: 401 UNAUTHORIZED
    else valid
        T->>DB: revoke it, insert the new token hash
        T-->>W: 200, new cookies
        W->>A: GET /bookings (retried)
    end
```

*Figure 4.3 — Sequence diagram of the session renewal.*

### 4.3.3 Class diagram of the sprint

```mermaid
classDiagram
    class User {
        +uuid id
        +string email
        +string passwordHash
        +PlatformRole role
        +string googleId
        +datetime emailVerifiedAt
        +bool isActive
    }
    class RefreshToken {
        +uuid id
        +uuid familyId
        +string tokenHash
        +datetime expiresAt
        +datetime revokedAt
    }
    class AuthToken {
        +uuid id
        +AuthTokenType type
        +string tokenHash
        +datetime expiresAt
        +datetime usedAt
    }
    User "1" -- "0..*" RefreshToken
    User "1" -- "0..*" AuthToken
```

*Figure 4.4 — Class diagram of Sprint 1.*

### 4.3.4 Design decisions

| Decision | Justification |
|---|---|
| Tokens in `HttpOnly` cookies | A script injected into the page (XSS) cannot read them. |
| Short access token (15 min) + rotating refresh token (30 days) | A stolen access token is useful only briefly; a stolen refresh token is detected at its reuse. |
| Refresh and one-time tokens stored as SHA-256 hashes | A database leak does not expose usable tokens. |
| argon2id through `Bun.password` | Current OWASP recommendation, built into the runtime. |
| No Passport | With cookies, verifying the session is a few lines in a guard; Google OAuth uses the lightweight `arctic` library. |

## 4.4 Implementation

### 4.4.1 Uniform responses and errors

Every error leaving the API is built from a code of `@bookie/kit`, which carries both its HTTP status and its default message, so that adding a code is a single change shared by the API and the web application:

```ts
// packages/kit/constants/api-error.constant.ts
export const API_ERRORS = {
  VALIDATION_FAILED: { status: 400, message: 'Some fields are invalid.' },
  UNAUTHORIZED: { status: 401, message: 'You need to sign in.' },
  NOT_FOUND: { status: 404, message: 'This resource does not exist.' },
  CONFLICT: { status: 409, message: 'This conflicts with existing data.' },
  // ...
} as const satisfies Record<string, { status: number; message: string }>
```

```ts
// apps/api/common/exceptions/api.exception.ts
export class ApiException extends HttpException {
  constructor(
    readonly code: ApiErrorCode,
    message: string = API_ERRORS[code].message
  ) {
    super(message, API_ERRORS[code].status)
  }
}

// usage in a service
throw new ApiException('NOT_FOUND', 'Booking not found')
```

The global `ApiExceptionFilter` turns any error into the `ApiError` envelope: `ApiException`s keep their code; Nest's own exceptions get a code from their status; PostgreSQL errors caused by bad data (unique or foreign-key violations, invalid values) become `CONFLICT` or `BAD_REQUEST` without revealing table or constraint names; anything else is logged and answered as `INTERNAL_ERROR`.

### 4.4.2 Validation shared with the web application

Request schemas are written once in `@bookie/kit`. The API turns them into DTO classes, validated automatically by the global `ZodValidationPipe`; the web application uses the same schemas in its forms.

```ts
// packages/kit/schemas/auth.schema.ts
export const loginSchema = z.strictObject({
  email: z.email(),
  password: z.string().min(8).max(128),
})

// apps/api/modules/identity/dto/auth.dto.ts
export class LoginDto extends createZodDto(loginSchema) {}

// apps/api/modules/identity/auth.controller.ts
@Public()
@Throttle({ default: { limit: 5, ttl: 60_000 } })
@Post('login')
login(@Body() body: LoginDto, @Res({ passthrough: true }) res: Response) { ... }
```

### 4.4.3 Interfaces

> *[Figure 4.5 — Screenshot of the sign-up page.]*
>
> *[Figure 4.6 — Screenshot of the sign-in page, with a validation error.]*
>
> *[Figure 4.7 — Screenshot of the password recovery page.]*

## 4.5 Tests

### 4.5.1 HTTP layer

| # | Test | Expected result | Status |
|---|---|---|:---:|
| T1-01 | Valid body | `201`, `{ success: true, data }` with values parsed by the schema | ✓ |
| T1-02 | Invalid body | `400 VALIDATION_FAILED` with the issues per field | ✓ |
| T1-03 | Unknown field in the body | `400 VALIDATION_FAILED` | ✓ |
| T1-04 | Malformed JSON | `400 BAD_REQUEST` with a readable message | ✓ |
| T1-05 | `ApiException` thrown by a service | Its code, status and message | ✓ |
| T1-06 | Unexpected error | `500 INTERNAL_ERROR`, no internal detail | ✓ |
| T1-07 | Unknown route | `404 NOT_FOUND` | ✓ |
| T1-08 | Duplicate key in PostgreSQL | `409 CONFLICT`, no table or constraint name | ✓ |
| T1-09 | Invalid value rejected by PostgreSQL | `400 BAD_REQUEST` | ✓ |
| T1-10 | 101st request in a minute | `429 TOO_MANY_REQUESTS` | ✓ |

### 4.5.2 Authentication

The acceptance tests AT-01 to AT-13 of the [specification](../knowledge-base/03-authentication-system.md#9-acceptance-criteria) are automated end to end against a dedicated test database.

> *[Table 4.x — Results of the authentication acceptance tests, to fill in at the end of the sprint.]*

## 4.6 Sprint review and retrospective

> *[To complete at the end of the sprint: stories delivered, demonstration feedback from the Product Owner, what went well, what to improve in the next sprint.]*

## Conclusion

This sprint delivered the foundations of the platform — a typed monorepo, a uniform and safe exchange format shared with the web application, protection against common attacks — and secure authentication with rotating sessions in `HttpOnly` cookies. The next sprint builds the businesses and their teams on this foundation.

---

[← Previous: Chapter 3 — Architecture and design](04-chapter-3-architecture-and-design.md) · [Contents](README.md) · [Next: Chapter 5 — Sprint 2 →](06-sprint-2-businesses-and-staff.md)
