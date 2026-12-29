# Annex G: Bookings

A booking is a time for a service, taken from the calendar of a business. This page follows it from the opening hours to the visit.

## Opening hours

The owner and managers set the whole week at once with `PUT /availability/hours`: ranges of time per weekday, where the business is. A day can have several, for a break. A range that closes at or before its opening ends the next day, so `18:00` to `02:00` is a night.

Until then, the business is closed.

## Blocked times

`POST /availability/blocked` takes a time out of the calendar, for:

- the whole business, by default;
- one person, with `staffId`;
- one resource, with `resourceId`.

Send two instants, or two dates to block whole days, the last one included. `weekly: true` repeats it every week. Nothing can be blocked in the past, and a person's time only within the opening hours.

The owner and managers block anything; staff only their own time. An owner's own time is blocked in all of their businesses.

## Free times

`GET /availability?serviceId=&date=` gives the times a service can start on a date, and who is free at each. Anyone can ask, signed in or not. Add `staffId` for one person, or `guests` for a service that takes a resource.

A time is offered every 15 minutes from each opening, when:

1. the business is open for the whole service;
2. nothing is blocked for the business then;
3. if the service needs someone, a person who performs it is neither blocked nor busy;
4. if it needs a resource, a big enough one is neither blocked nor taken;
5. it is in the future, and no further ahead than the business allows.

Times are worked out from the time zone of the business, so they stay right on the days the clocks change.

## Making a booking

`POST /bookings` takes a `serviceId` and one of those times, and optionally `staffId`, `guests` and a `note`.

```mermaid
sequenceDiagram
    actor Client
    participant API
    participant DB as Database

    Client->>API: POST /bookings
    API->>DB: Lock the calendar of the business
    API->>DB: Read hours, blocked times and bookings
    alt The time is free
        API->>DB: Save the booking
        API-->>Client: pending, or confirmed
    else Somebody was faster
        API-->>Client: 409 SLOT_TAKEN
    end
```

The time is taken immediately, even though the booking is usually `pending` until the business confirms it. It never expires and never cancels itself.

The booking keeps the price and the notice of that moment, whatever changes later.

### Rules of a business

Each business sets these with `PATCH /businesses/mine/:id`. They apply to clients, not to the people of the business.

| Rule | Default | Range | Effect |
| --- | --- | --- | --- |
| `changeNotice` | 2 hours | 2 to 168 | Later than this before the start, a client can't move or cancel |
| `maxDaysAhead` | 90 days | 1 to 365 | How far ahead a client can book |
| `maxUpcoming` | 5 | 1 to 20 | How many bookings to come a client can have there (`BOOKING_LIMIT_REACHED`) |
| `autoConfirm` | `false` | | `true` confirms bookings at once |

A client also needs a phone number on their account (`PHONE_REQUIRED`).

### Booking for a customer

The owner, managers and staff book for someone by adding `customer`, with a name and maybe a phone number. The booking is confirmed at once.

They can choose any time from now on: a walk-in starts now, between two quarters of an hour, or while the business is closed (`isOutsideHours`). Someone must still be free, and nothing blocked.

The phone number finds the same customer in every business. If nobody has it, a **placeholder** is created: a user without an email, who can't sign in. Whoever later registers as a client with that number, or adds it to their profile, gets the placeholder's bookings.

> Nobody checks that a phone number belongs to the person who gives it. Only placeholders can be taken over this way, never someone's account.

### When nobody is chosen

Without `staffId`, the booking waits for someone of the business to take it, and shows `staff: null`. If only one person performs the service, it is theirs at once.

Meanwhile it holds the time of someone who could perform it, so the business never accepts more than its team can do. Who holds it can change: if that person is chosen for another booking, blocked or deactivated, the booking moves to someone else who is free.

```mermaid
flowchart LR
    A[Booked without choosing anyone] --> B[Holds someone's time]
    B -- that person is needed elsewhere --> C[Another free person holds it]
    C --> B
    B -- someone takes it, or is given it --> D[Assigned]
    B -- 2 hours before the start --> D
```

Someone takes it, or is given it, with `PATCH /bookings/:id` and a `staffId`. If nobody has by 2 hours before the start, it goes to whoever holds it. The business can still change that.

## Status

The status is computed from the dates of the booking, not stored.

```mermaid
stateDiagram-v2
    [*] --> pending: a client books
    [*] --> confirmed: the business books, or autoConfirm
    pending --> confirmed: the business confirms
    confirmed --> pending: the client moves it
    pending --> cancelled: either side cancels
    confirmed --> cancelled: either side cancels
    pending --> completed: it ends
    confirmed --> completed: it ends, or the customer came
    pending --> no_show: the customer did not come
    confirmed --> no_show: the customer did not come
    completed --> no_show: corrected
    no_show --> completed: corrected
```

With `autoConfirm`, a booking a client moves stays confirmed.

## Changing a booking

| Action | Route | Client | Business |
| --- | --- | --- | --- |
| Confirm | `POST /bookings/:id/confirm` | No | Until it starts |
| Move, or change the person or guests | `PATCH /bookings/:id` | Until `changeNotice` before the start | Until it starts |
| Choose the resource | `PATCH /bookings/:id` | No | Until it starts |
| Cancel | `POST /bookings/:id/cancel` | Until `changeNotice` before the start, or within 10 minutes of booking | Until it ends |
| Say whether they came | `POST /bookings/:id/attendance` | No | Once it has started |

Anyone who works for the business can do its part, staff included. Whoever cancels can give a `reason`.

A change by the business confirms the booking, and the customer is emailed if the time, the guests or the person they had changed. Moving a booking doesn't change its price. Marking a no-show frees the rest of the time.

## When something changes

Changing the calendar never cancels a booking. Instead, the answer lists the bookings it affects in `bookings`, for the business to move, give to someone else or cancel. This applies to:

- changing the opening hours;
- blocking a time;
- deactivating someone;
- changing who performs a service;
- pausing the business.

Bookings that nobody has taken yet go to someone else first, if possible. The opening hours and blocked times keep listing the affected bookings each time they are read, until they are dealt with.

## No double bookings

Two things prevent them, on purpose:

1. **A lock.** Anything that takes a time first locks the calendar of the business. Requests that arrive together are handled one after the other, and the later ones see the earlier booking.
2. **A constraint.** The database refuses a booking that overlaps another for the same person or the same resource, break included. This holds even if the code has a bug.

```sql
EXCLUDE USING gist (
  staff_id WITH =,
  tstzrange(starts_at, COALESCE(busy_until, ends_at)) WITH &&
) WHERE (cancelled_at IS NULL AND came IS NOT FALSE)
```

Cancelled bookings and no-shows don't count. An owner with several businesses is one person: a booking in one makes them busy in all.

## Lists

`GET /bookings` gives the user's own bookings, or those of a business with `businessId`, 100 per page.

| Parameter | Effect |
| --- | --- |
| `status` | One or more statuses, separated by commas |
| `from`, `to` | Dates where the business is, both included |
| `customerId` | One customer, with `businessId` |
| `order` | `asc` by default, or `desc` for the latest first |
| `page` | From 1 |

Everyone who works at a business sees all of its bookings.

---

[← Annex F](annex-f-businesses.md) · [Contents](../README.md) · [Annex H →](annex-h-emails-and-tasks.md)
