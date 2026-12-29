# Chapter 4: Sprint 1, Foundations and authentication

## Introduction

The first sprint lays the foundations every other one relies on, and delivers accounts and sign-in.

**Goal:** *users can create an account and sign in safely, on a base that handles every request the same way.*

## 4.1 Sprint backlog

| Story | Work |
| --- | --- |
| US-01 | Repository, shared package, environment validated at startup |
| | Uniform answers, error codes, validation, rate limits, API documentation |
| US-02 | Registration of clients and owners, sign-in, roles and abilities |
| US-03 | Access and refresh tokens, sessions, sign-out on one or every device |
| US-04 | Email verification, password change and reset |
| US-05 | Sign-in with Google, linking and unlinking an account |

## 4.2 Analysis

```mermaid
flowchart LR
    visitor([Visitor])
    user([Signed-in user])
    google([Google])
    mail([Email server])
    subgraph Accounts
        a((Register))
        b((Verify the address))
        c((Sign in))
        d((Sign in with Google))
        e((Recover the password))
        f((Manage devices))
        g((Change the password))
        h((Delete the account))
    end
    visitor --> a
    visitor --> b
    visitor --> c
    visitor --> d
    visitor --> e
    user --> f
    user --> g
    user --> h
    d --- google
    a --- mail
    e --- mail
```

*Figure 4.1. Use cases of Sprint 1.*

**Description of "Sign in"**

| | |
| --- | --- |
| Actor | Visitor |
| Precondition | They have an account |
| Main scenario | 1. They send their email and password. 2. The system counts the attempt for this address. 3. It checks the password against its hash. 4. It opens a session for this device. 5. It answers with the user and two tokens |
| Unknown email or wrong password | `INVALID_CREDENTIALS`, identical in both cases |
| Too many attempts | `TOO_MANY_REQUESTS`, even with the right password |
| Unverified owner, right password | `EMAIL_NOT_VERIFIED`, and a new link is emailed |
| Deactivated account, right password | `ACCOUNT_DEACTIVATED` |
| Account that only uses Google | `PASSWORD_NOT_SET`, and a link to choose a password is emailed |

## 4.3 Design

### 4.3.1 Data

```mermaid
classDiagram
    class User {
        email
        password hash
        role
        abilities
        googleId
        emailVerifiedAt
        isActive
    }
    class UserSession {
        userAgent
        ip
        lastUsedAt
        expiresAt
    }
    class UserToken {
        tokenHash
        expiresAt
        usedAt
    }
    class LoginAttempt {
        email
        count
        expiresAt
    }
    User "1" -- "*" UserSession : is signed in with
    UserSession "1" -- "*" UserToken : is renewed by
```

*Figure 4.2. Classes of Sprint 1.*

### 4.3.2 Renewing a session

An access token lives 15 minutes. A refresh token, kept 30 days, obtains the next pair and works once. If it is used again later, someone may have copied it, so the session is ended.

```mermaid
sequenceDiagram
    participant A as Application
    participant S as AuthService
    participant U as UsersService
    participant DB as PostgreSQL

    A->>S: refresh(token)
    S->>S: Check the signature and the purpose
    S->>U: consumeToken(token)
    U->>DB: Find its hash and mark it used
    alt First use, or within 30 seconds of it
        U-->>S: The user and the session
        S->>DB: Store the hash of a new refresh token
        S-->>A: New access and refresh tokens
    else Used before
        U->>DB: End the session
        S-->>A: 401 UNAUTHORIZED
    end
```

*Figure 4.3. Renewing a session.*

The 30 seconds were added for two browser tabs that refresh at the same time, which would otherwise be mistaken for a theft.

### 4.3.3 Decisions

| Decision | Reason |
| --- | --- |
| Read the account and session on every request | A sign-out, a deactivation or a change of role applies at once, at the cost of one query |
| Store only the hash of refresh tokens | A leaked database gives no usable token |
| Give each token a purpose | An email link cannot be used to sign in, nor the reverse |
| Same answers whether or not an account exists | Nobody can find out who is registered |
| Count attempts per address, and not only per IP | An attack spread over many machines is slowed too |
| Let clients book before verifying their address, but not owners | Less friction to book, more care for those who publish a business |

## 4.4 Implementation

A shared schema validates a request, and gives its type to the API:

```ts
export const loginSchema = z.strictObject({
  email: createUserSchema.shape.email,
  password: z.string().min(1).max(128),
})
```

A strict object refuses unknown fields, so nobody can give themselves a role by adding one to the request.

The API documents itself from the same schemas, and the documentation page can send requests:

> *[Figure 4.4. Screenshot of the documentation page, at `/docs`.]*
>
> *[Figure 4.5. Screenshot of the verification email.]*

## 4.5 Tests

| Tested | Expected result |
| --- | --- |
| Wrong password, then unknown email | The same answer |
| Attempts all sent at once on one address | The limit holds |
| Refresh token used twice within 30 seconds, then later | Accepted, then the session ends |
| Session ended on one device | Its access token stops at once; other devices are unaffected |
| Reset link used twice | Refused the second time |
| Google sign-in started in another browser | Refused |
| Token signed with another secret, or unsigned | Refused |

## 4.6 Review and retrospective

> *[To complete: what was shown, what was accepted, what to improve.]*

## Conclusion

Users have accounts, and every route that follows is protected, validated and documented by default. The next sprint gives them businesses.

---

[← Chapter 3](chapter-3-architecture-and-design.md) · [Contents](../README.md) · [Chapter 5 →](chapter-5-sprint-2-businesses-and-staff.md)
