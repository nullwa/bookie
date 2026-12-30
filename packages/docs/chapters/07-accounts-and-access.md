# Chapter 7: Accounts and access

This chapter describes the kinds of accounts, their rights, and how people sign in, stay signed in and recover their access.

## 7.1 Kinds of accounts

| Role | How the account is created | Signs in with |
| --- | --- | --- |
| `client` | Registers, or signs in with Google | Their email, verified or not |
| `owner` | Registers with `role: "owner"`, or signs in with Google from the business sign-up page | Their email, once verified |
| `manager`, `staff` | Created by [their business](08-businesses.md#83-staff) | `<username>@<business slug>.bookie` |
| `admin` | From the terminal, with [`db:admin`](../annexes/a-getting-started.md#a4-create-an-admin) | Their email |

A client must give a phone number to register, in international format (`+21671123456`), so businesses can reach them. A client who came through Google adds it to their profile before booking.

Managers' and staff's addresses have no inbox. Nothing is emailed to them, nobody can register with one, and a forgotten password is replaced by the business.

## 7.2 Roles and abilities

A role comes with abilities, written `<thing>:<action>`. They are copied to the account (`users.abilities`), and routes check them.

| Ability | Admin | Owner | Manager | Staff | Client |
| --- | :-: | :-: | :-: | :-: | :-: |
| `user:view`, `user:mod`, `user:delete` | ✓ | | | | |
| `staff:view` | ✓ | ✓ | ✓ | ✓ | |
| `staff:mod` | ✓ | ✓ | ✓ | | |
| `staff:delete` | ✓ | ✓ | | | |
| `service:view` | ✓ | ✓ | ✓ | ✓ | |
| `service:mod` | ✓ | ✓ | ✓ | | |
| `service:delete` | ✓ | ✓ | | | |

An ability is not enough on its own: the user must also belong to the business concerned. An admin manages accounts, plans and resource types, but does not get into a business's data.

No route uses `user:delete` or `staff:delete` yet. Only an owner can delete a staff account, which is checked by role.

## 7.3 Signing in

`POST /auth/login` takes an email and a password, and answers with the user and two tokens:

| | Access token | Refresh token |
| --- | --- | --- |
| Use | Sent with every request, as `Authorization: Bearer <token>` | Sent to `POST /auth/refresh` for a new pair |
| Lives | 15 minutes (`AUTH_ACCESS_TTL`) | 30 days (`AUTH_REFRESH_TTL`), renewed with each pair |
| Carries | The user, the session, the role and the abilities | The user, and a unique id |
| Kept by the API | No | Only its SHA-256 hash |

Both are in the body of the answer. The API sets no sign-in cookie, so the client decides where to keep them.

An unknown email and a wrong password get the same answer, after the same amount of work. The exception is an active account that only uses Google: it is told so with `PASSWORD_NOT_SET`, and emailed a link to choose a password. Someone is only told that an account is deactivated or unverified once the password is right.

Every token carries its purpose, so a link sent by email cannot be used to sign in, nor the reverse.

### Limits

- 5 attempts a minute from one IP address.
- 10 attempts in 15 minutes on one email address, wherever they come from and whether or not it has an account. Past that, even the right password is refused. A successful sign-in or a password reset starts the count again.

## 7.4 Sessions

Each sign-in starts a session, one per device. `GET /auth/sessions` lists them with their browser, IP address and last use; `DELETE /auth/sessions/:id` ends one.

Every request reads the account and its session from the database. Signing out, a deactivation or a change of role therefore applies to the next request, without waiting for the access token to expire.

### Refreshing

```mermaid
sequenceDiagram
    participant App
    participant API
    participant DB as Database

    App->>API: Request with an expired access token
    API-->>App: 401 TOKEN_EXPIRED
    App->>API: POST /auth/refresh
    API->>DB: Mark the refresh token as used
    alt First use, or within 30 seconds of it
        API->>DB: Store the hash of a new refresh token
        API-->>App: A new pair of tokens
    else Used again later
        API->>DB: End the session
        API-->>App: 401 UNAUTHORIZED
    end
    App->>API: The request again, with the new access token
```

*Figure 7.1. Refreshing a session.*

A refresh token works once. If it comes back after that, someone may have stolen it, so its session ends. The 30 seconds are for two tabs that refresh at the same moment. Other devices are not affected.

An app should refresh on `TOKEN_EXPIRED`, and show the sign-in page on `UNAUTHORIZED`.

## 7.5 Verifying an email address

Registering sends a link to `GET /auth/verify-email`, which answers with a web page. It works for 24 hours, and opening it twice is fine. `POST /auth/resend-verification` sends another.

- **Clients** can sign in and book before verifying.
- **Owners** are refused with `EMAIL_NOT_VERIFIED`, and get a new link when they try with the right password.

An account still unverified after 7 days is deleted, which frees its address, unless it has a booking or a session. Clients get a reminder two days before.

## 7.6 Passwords

A password has 8 to 128 characters and is stored as an argon2id hash.

| Action | Route | What else happens |
| --- | --- | --- |
| Change it | `POST /auth/change-password`, with the current one | Other devices are signed out; the user is emailed |
| Ask for a reset | `POST /auth/forgot-password` | A link to the web app's `/reset-password?token=…` is emailed. It works once, for an hour |
| Reset it | `POST /auth/reset-password`, with the token | Every device is signed out, the address is marked verified, the user is emailed |

Asking for a reset or a verification link always gets the same answer, so it does not reveal who has an account. An address gets at most one email of each kind per minute.

## 7.7 Google sign-in

It is on when `GOOGLE_CLIENT` is [set](../annexes/b-configuration.md#setting-up-google-sign-in).

```mermaid
sequenceDiagram
    participant App as Web app
    participant API
    participant Google

    App->>API: Open GET /auth/google
    API->>Google: Redirect, with a state and a PKCE challenge
    Google->>API: GET /auth/google/callback
    API->>App: Redirect to /auth/google/callback#refreshToken=…
    App->>API: POST /auth/refresh
    API-->>App: The user and a normal pair of tokens
```

*Figure 7.2. Signing in with Google.*

The web app needs a page at `<MAIL_FRONTEND_URL>/auth/google/callback` that reads what comes after `#`:

| After `#` | Meaning |
| --- | --- |
| `refreshToken=…` | Signed in. The token lives 2 minutes and works strictly once: swap it at once |
| `linked=1` | The Google account was linked |
| `error=<code>` | It failed; the code is one of the [error codes](../annexes/c-api-reference.md#c11-error-codes) |

A new account is a client. For an owner, open `GET /auth/google?role=owner`. An existing account keeps its role.

**Same email, existing account.** The Google account is linked to it. If that email was never verified, whoever registered it may not own it: its password and sessions are removed, and the account goes to the person Google vouches for.

**Linking from the settings.** `POST /auth/google/link` sets a cookie that lasts 10 minutes, then the browser opens `GET /auth/google?link=1`. For the cookie to come back, the web app and the API must be on the same site. `DELETE /auth/google` unlinks the account.

**No password.** An account that only uses Google gets `PASSWORD_NOT_SET` when a password is needed. The usual reset link lets it choose a first one, which it needs before unlinking Google or deleting itself.

## 7.8 Profile

Anyone signed in reads their account at `GET /auth/me`, and changes their name, phone number or picture address with `PATCH /users/me`. `PUT /users/me/avatar` [uploads a picture](08-businesses.md#87-pictures). The email address cannot be changed yet.

## 7.9 Deleting an account

`POST /auth/delete-account` needs the password. Clients and owners can delete theirs; an owner's businesses and their staff accounts go with it. Admins cannot, so the platform always has one. Managers' and staff's accounts are deleted by their owner.

It is refused with `CONFLICT` while there are bookings to come. Past bookings are kept, under the name "Deleted account". See [What deletion does](06-data-model.md#66-what-deletion-does).

## 7.10 Administration

Admins list the accounts, with search and a role filter (`GET /users`), deactivate and reactivate them, and change an owner's [plan](08-businesses.md#plans). Deactivating signs the person out everywhere at once. An admin cannot deactivate their own account.

---

[← Chapter 6](06-data-model.md) · [Contents](../README.md) · [Chapter 8 →](08-businesses.md)
