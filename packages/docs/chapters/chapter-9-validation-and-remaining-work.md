# Chapter 9: Validation and remaining work

## Introduction

This chapter reports how the platform was verified, states its limits, and describes what remains to be done.

## 9.1 Testing approach

The tests mostly work end to end: they start the application, send HTTP requests and check the answers and the database. This verifies together the access rules, the validation, the services and the constraints. A real PostgreSQL is necessary, since locks and exclusion constraints cannot be imitated faithfully.

Each run rebuilds a separate database. Google and the email server are replaced, so no test depends on an outside service.

## 9.2 Results

Run of 29 December 2026: **327 tests, all passing**.

| Subject | Tests |
| --- | :-: |
| Authentication and sessions | 101 |
| Bookings | 84 |
| Opening hours and free times | 21 |
| Email and page templates | 16 |
| Staff | 15 |
| Businesses | 14 |
| Access control | 14 |
| Answers, errors and rate limits | 12 |
| Services | 10 |
| API documentation | 10 |
| Development data | 10 |
| Pictures and accounts | 7 |
| Profiles | 4 |
| Environment | 4 |
| Time zones | 4 |
| Startup | 1 |

One of them compares the API's real answers with its documentation, so the two cannot drift apart unnoticed.

Performance under load was not measured. *[To complete if measurements are made.]*

## 9.3 Known limits

| Limit | Consequence | Possible answer |
| --- | --- | --- |
| Phone numbers are not verified | Someone could claim bookings made for another person's number | A code by SMS |
| Rate limits are kept in memory | Each instance counts separately | Shared storage, such as Redis |
| No migrations | The tables cannot be updated safely in production | TypeORM migrations, before the first deployment |
| Pictures are stored on the server's disk | Several servers would not share them | Object storage |
| Pictures are kept as sent | They may contain where they were taken | Resizing, which removes it |
| Bookings of one business are saved one at a time | A limit for a very busy business | To be measured first |

## 9.4 Remaining work

### 9.4.1 Web application

A Next.js application is planned, with three spaces: booking pages, the dashboard of a business, and the back-office. It will reuse the shared package: its types, its validation schemas in forms, and the error codes.

### 9.4.2 Online payment

Two providers are considered: ClicToPay for cards in Tunisian dinars, and Stripe for international cards. A common interface would hide their differences. The points to decide are when to charge (at the booking, or at its confirmation), what to refund depending on who cancels, and how long to hold a time for a payment in progress.

### 9.4.3 Statistics

The data exists: bookings keep their price, their dates and the attendance. The number of bookings, the no-show rate, the most requested services and the occupancy can be computed from it. Real revenue requires payments.

### 9.4.4 Smaller features

An account cannot change its email address yet, and emails are the only channel: there are no SMS or push notifications.

### 9.4.5 Deployment

Migrations, storage for the pictures, backups and monitoring are needed before opening the platform to real businesses.

## Conclusion

The rules of the platform are complete and verified. What remains is mostly to put them in the hands of users.

---

[← Chapter 8](chapter-8-sprint-5-notifications-and-administration.md) · [Contents](../README.md) · [General conclusion →](../general-conclusion.md)
