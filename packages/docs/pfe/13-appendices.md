# Appendices

## Appendix A — Development environment

### A.1 Tools

| Tool | Version | Use |
|---|---|---|
| Bun | 1.4.5 | Runtime, package manager, test runner |
| TypeScript | 7 | Language |
| Turborepo | 2 | Monorepo task pipeline |
| PostgreSQL | 19 | Database |
| Drizzle Kit | 0.31 | Migrations, database browser |
| oxlint | 1 | Linter |
| Visual Studio Code | — | Editor |
| Git and GitHub | — | Version control |
| YouTrack | — | Product backlog, sprints, knowledge base |

### A.2 Getting started

```sh
bun install                              # install every workspace's dependencies
# create .env at the repository root (variables listed in the README)
(cd apps/api && bun run db:migrate)      # apply the migrations
bun run dev:api                          # start the API in watch mode
```

The full instructions are in the repository's [README](../../../README.md).

### A.3 Main scripts

| Script | Location | Effect |
|---|---|---|
| `bun run dev` | root | Starts every application in watch mode |
| `bun run build` | root | Type-checks every application and package |
| `bun run test:e2e` | `apps/api` | Runs the end-to-end tests against the test database |
| `bun run db:generate` | `apps/api` | Generates a migration from the schema changes |
| `bun run db:migrate` | `apps/api` | Applies the pending migrations |

## Appendix B — API conventions

### B.1 Successful response

```json
{
  "success": true,
  "data": { "id": "6f1c…", "status": "CONFIRMED", "startsAt": "2026-03-14T09:00:00Z" }
}
```

### B.2 Error response

```json
{
  "success": false,
  "error": {
    "status": 400,
    "code": "VALIDATION_FAILED",
    "message": "Some fields are invalid.",
    "issues": [{ "path": "email", "message": "Invalid email address" }]
  }
}
```

`issues` is present only for `VALIDATION_FAILED`. The `message` is meant for people; the web application relies on the `code`.

### B.3 Routes

| Pattern | Example |
|---|---|
| Platform resources | `GET /auth/me` |
| Business resources | `GET /businesses/:businessId/bookings?from=2026-03-01&to=2026-03-31` |
| Public business pages | `GET /public/businesses/:slug` |
| Actions on a resource | `POST /bookings/:id/cancel` |

## Appendix C — Error codes

Error codes are defined once in `@bookie/kit` (`API_ERRORS`), each with its HTTP status and its default message.

| Code | Status | Default message | Introduced in |
|---|:---:|---|---|
| `BAD_REQUEST` | 400 | The request is invalid. | Sprint 1 |
| `VALIDATION_FAILED` | 400 | Some fields are invalid. | Sprint 1 |
| `UNAUTHORIZED` | 401 | You need to sign in. | Sprint 1 |
| `FORBIDDEN` | 403 | You are not allowed to do this. | Sprint 1 |
| `NOT_FOUND` | 404 | This resource does not exist. | Sprint 1 |
| `CONFLICT` | 409 | This conflicts with existing data. | Sprint 1 |
| `TOO_MANY_REQUESTS` | 429 | Too many requests, try again later. | Sprint 1 |
| `INTERNAL_ERROR` | 500 | Something went wrong on our side, try again later. | Sprint 1 |
| `INVALID_CREDENTIALS` | 401 | Invalid email or password. | Sprint 1 |
| `SESSION_EXPIRED` | 401 | Your session has expired. | Sprint 1 |
| `EMAIL_ALREADY_USED` | 409 | An account already exists with this email. | Sprint 1 |
| `EMAIL_NOT_VERIFIED` | 403 | Verify your email address to continue. | Sprint 1 |
| `INVALID_TOKEN` | 400 | This link is invalid or has expired. | Sprint 1 |
| `ALREADY_MEMBER` | 409 | You already belong to a business. | Sprint 2 |
| `SLOT_TAKEN` | 409 | This time slot is no longer available. | Sprint 4 |
| `RESERVATION_EXPIRED` | 409 | Your reservation has expired, choose a new time. | Sprint 4 |
| `CANCELLATION_WINDOW_PASSED` | 409 | This booking can no longer be changed online. | Sprint 4 |
| `PAYMENT_FAILED` | 402 | The payment was declined. | Sprint 5 |
| `PLAN_LIMIT_REACHED` | 403 | Your plan's limit is reached; upgrade to continue. | Sprint 6 |

---

[← Previous: References](12-references.md) · [Contents](README.md)
