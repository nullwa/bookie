# Chapter 10: Emails and scheduled tasks

This chapter lists every email the platform sends and every task it runs on its own.

## 10.1 Emails

The templates are in `packages/kit/templates`. Each email is sent as HTML and as plain text. Sending never delays or fails a request: a problem is written to the log.

Without `MAIL_HOST`, emails are written to the log instead. Managers and staff never get any, since their addresses have no inbox.

### About the account

| Email | Sent when |
| --- | --- |
| Verify your email address | Registering, asking again, or an unverified owner signing in |
| Reminder: verify your email address | Two days before an unverified client's account is deleted |
| Reset your password | Asking for it |
| Set your password | The same, for an account that only uses Google |
| Your password was changed | After a change or a reset |
| Your account was deleted | After deleting it |

### To the customer of a booking

Only customers with an account get them, not placeholders.

| Email | Sent when |
| --- | --- |
| Booking received | They booked, and the business has to confirm |
| Booking confirmed | Within a minute of being confirmed |
| Booking changed | The business changed the time, the guests or their person |
| Booking cancelled | The business cancelled, with its reason |
| Booking reminder | 24 hours before a confirmed booking, unless they were told about it since |
| Booking not confirmed yet | 2 hours before the start, with the phone number of the business |

### To the owner

| Email | Sent when |
| --- | --- |
| Bookings to confirm | Some are waiting. One email lists them all: once a day, every 3 hours for those within a day, and 2 hours before |
| Your business will be deleted | 7 days and 1 day before a paused business is deleted |

The owner is not emailed about each new booking.

## 10.2 Scheduled tasks

They run inside the API, so nothing happens while it is stopped. The next run catches up. Hours are those of the server.

| When | Task | What it does |
| --- | --- | --- |
| Every minute | `BookingsTasks` | Assigns bookings nobody has taken, 2 hours before they start |
| | | Sends confirmations, reminders and warnings to customers |
| | | Reminds owners of bookings to confirm |
| Every hour | `BusinessesTasks` | Warns owners of paused businesses, and deletes those paused for 30 days |
| | `UsersTasks` | Deletes expired sessions, refresh tokens and sign-in counts |
| Every day, 3 AM | `UsersTasks` | Deletes accounts left unverified for 7 days, without a booking or a session |
| Every day, 4 AM | `PicturesTasks` | Deletes uploaded pictures nothing uses |
| Every day, 9 AM | `AuthTasks` | Reminds clients to verify their address |

## 10.3 Sending an email once

Several instances of the API may run the same task at once. Each one first marks the email as sent with a conditional update, and only the instance that changed the row sends it.

```mermaid
sequenceDiagram
    participant I1 as Instance 1
    participant I2 as Instance 2
    participant DB as PostgreSQL

    I1->>DB: Mark as sent, if not already
    I2->>DB: Mark as sent, if not already
    DB-->>I1: 1 row changed
    DB-->>I2: 0 rows changed
    I1->>I1: Send the email
    I2->>I2: Do nothing
```

*Figure 10.1. Two instances and one email.*

As a result, a booking email whose sending fails is not tried again. The failure is written to the log.

---

[← Chapter 9](09-availability-and-bookings.md) · [Contents](../README.md) · [Chapter 11 →](11-quality.md)
