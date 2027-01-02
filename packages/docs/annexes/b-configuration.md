# Annex B: Configuration

This annex lists the settings of the API and what to check before going to production.

## B.1 Principle

Every app reads its settings from one `.env` file at the repository root. It is git-ignored; [`.env.example`](../../../.env.example) is its template. The API checks the values at startup (`apps/api/config/env.config.ts`) and refuses to start if one is wrong.

A duration is a number followed by `s`, `m`, `h` or `d`: `30s`, `15m`, `24h`, `30d`.

## B.2 General

| Variable | Default | What it sets |
| --- | --- | --- |
| `APP_NAME` | | The name of the project. The API does not read it |
| `APP_ENV` | `development` | `development`, `staging` or `production`. The `dev` scripts read it from `.env`: restart them after a change. The `stage` and `start` scripts of the API set their own, and so do the `build:stage` and `build` scripts of the website. There is no `NODE_ENV` |

## B.3 API

| Variable | Default | What it sets |
| --- | --- | --- |
| `API_PORT` | `4000` | The port the API listens on. A host that sets `PORT`, such as Vercel, wins over it |
| `API_CORS` | `http://localhost:3000` | The origin allowed to call it from a browser |
| `API_URL` | `http://localhost:<API_PORT>` | Its public address, used in emails, picture links and the Google callback. With a path, such as `https://bookie.tn/api`, every route moves under it |
| `API_TRUST_PROXY` | `0` | The number of reverse proxies in front of it. Without it, rate limits count the proxy's address instead of each visitor's |
| `API_UPLOADS_DIR` | `uploads` | The folder of the uploaded pictures, absolute or relative to `apps/api` |

## B.4 Database

| Variable | Default | What it sets |
| --- | --- | --- |
| `DATABASE_URL` | Required | The PostgreSQL connection string |
| `DATABASE_SYNC` | `false` | `true` updates the tables from the entities at startup. The template sets it to `true`; production refuses it |

## B.5 Sign-in

| Variable | Default | What it sets |
| --- | --- | --- |
| `AUTH_JWT_SECRET` | Required | Signs access tokens and the links in emails. At least 32 characters |
| `AUTH_JWT_REFRESH_SECRET` | Required | Signs refresh tokens. At least 32 characters, different from the other |
| `AUTH_ACCESS_TTL` | `15m` | How long an access token works |
| `AUTH_REFRESH_TTL` | `30d` | How long someone stays signed in without using the app |
| `AUTH_EMAIL_VERIFICATION_TTL` | `24h` | How long a verification link works |
| `AUTH_EMAIL_COOLDOWN` | `1m` | The least time between two emails of the same kind to one address |
| `AUTH_UNVERIFIED_TTL` | `7d` | How long an unverified, unused account is kept |
| `GOOGLE_CLIENT` | Empty | The Google OAuth client id. Empty turns Google sign-in off |
| `GOOGLE_SECRET` | Empty | Its secret, required with `GOOGLE_CLIENT` |

### Setting up Google sign-in

1. In Google Cloud, open **APIs & Services > Credentials** and create an OAuth client of type **Web application**.
2. Add `<API_URL>/auth/google/callback` to its authorised redirect URIs.
3. Copy its id and secret to `GOOGLE_CLIENT` and `GOOGLE_SECRET`.

[Accounts and access](../chapters/07-accounts-and-access.md#77-google-sign-in) explains what the web app has to do.

## B.6 Email

| Variable | Default | What it sets |
| --- | --- | --- |
| `MAIL_HOST` | Empty | The SMTP server. Empty writes each email to the API's log instead, links included; production refuses it empty |
| `MAIL_PORT` | `587` | Its port. `465` uses TLS from the start |
| `MAIL_USER`, `MAIL_PASS` | Empty | Its credentials |
| `MAIL_FROM_NAME` | `Bookie` | The sender's name |
| `MAIL_FROM_EMAIL` | `no-reply@bookie.test` | The sender's address |
| `MAIL_SUPPORT_EMAIL` | Empty | The address shown at the bottom of emails, if any |
| `MAIL_FRONTEND_URL` | `http://localhost:3000` | The web app. Password reset links and Google sign-in lead there |
| `MAIL_RESET_PASSWORD_VALIDITY` | `1h` | How long a password reset link works |

To see how emails look without sending any, use an SMTP sandbox such as [Mailtrap](https://mailtrap.io).

## B.7 Before going to production

- Set `APP_ENV=production` (`bun run start` does), `DATABASE_SYNC=false` and a real `MAIL_HOST`. `/docs` and `/dev/seed` are then gone.
- Have a way to create the tables: there are no [migrations](a-getting-started.md#a8-database-schema) yet.
- Set `API_URL`, `API_CORS` and `MAIL_FRONTEND_URL` to the public addresses. Pictures are stored with their full address, so changing `API_URL` later means updating them in the database.
- Set `API_TRUST_PROXY` if there is a load balancer or reverse proxy.
- Put `API_UPLOADS_DIR` on storage that survives a deployment, and back it up together with the database.
- Run a single instance, or accept that each one counts requests for its own [rate limits](../chapters/04-architecture.md#47-rate-limits).
- Create the first admin with [`db:admin`](a-getting-started.md#a4-create-an-admin).

---

[← Annex A](a-getting-started.md) · [Contents](../README.md) · [Annex C →](c-api-reference.md)
