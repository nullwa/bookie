# Annex H: Emails and scheduled tasks

## Emails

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

The owner isn't emailed about each new booking.

## Scheduled tasks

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

Each email is marked as sent in the database before it leaves, so several instances of the API don't send it twice.

---

[← Annex G](annex-g-bookings.md) · [Contents](../README.md) · [Annex I →](annex-i-api-reference.md)
