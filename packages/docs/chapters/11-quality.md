# Chapter 11: Quality

This chapter describes how the API is verified, the latest results and the known limits.

## 11.1 Checks

| Check | Command | What it covers |
| --- | --- | --- |
| Types | `bun run build` | Every application and package, in strict mode |
| Lint | `bun run lint` | The API and the web application, with type information |
| Tests | `bun run test`, from `apps/api` | The behaviour of the API |

They are run by hand: the repository has no continuous integration.

## 11.2 Test strategy

Most tests are end-to-end. They start the application, send HTTP requests, and check the answers and the database. Guards, validation, services and constraints are therefore tested together.

- **Real database.** Locks and exclusion constraints cannot be imitated faithfully, so the tests use PostgreSQL, in a separate database rebuilt on each run.
- **No outside service.** Google and the email server are replaced.
- **Concurrency.** The booking tests send simultaneous requests for the same time and check that only the possible number succeeds.
- **Documentation.** One test compares real answers with the OpenAPI document.

[Getting started](../annexes/a-getting-started.md#a6-tests) explains how to run them.

## 11.3 Results

Full run of 29 December 2026: 327 tests, all passing.

| Subject | Tests |
| --- | --: |
| Authentication and sessions | 101 |
| Bookings | 84 |
| Availability | 21 |
| Email and page templates | 16 |
| Staff | 15 |
| Businesses | 14 |
| Roles and abilities | 14 |
| Answers, errors and rate limits | 12 |
| Services | 10 |
| API documentation | 10 |
| Seed data | 10 |
| Pictures | 7 |
| Users | 4 |
| Environment | 4 |
| Time zones | 4 |
| Startup | 1 |
| **Total** | **327** |

Performance under load has not been measured.

## 11.4 Known limits

| Limit | Consequence | Direction |
| --- | --- | --- |
| Phone numbers are not verified | Someone can claim the bookings made for another person's number | Verify by SMS before launch |
| Registration, and sign-in to an account that only uses Google, reveal that an address has an account | An address can be tested | To be decided |
| Rate limits are kept in memory | Each instance counts separately, and a restart resets them | Shared storage, such as Redis |
| No migrations | The production tables cannot be created or updated | Required before the first deployment |
| Pictures are stored as sent, on the server's disk | They can contain a location; instances do not share them | Resize before upload; object storage |
| Bookings of one business are saved one at a time | A possible limit for a very busy business | Measure first |
| A booking email that fails is not sent again | The failure is only in the log | Retry |

---

[← Chapter 10](10-emails-and-tasks.md) · [Contents](../README.md) · [Chapter 12 →](12-status-and-roadmap.md)
