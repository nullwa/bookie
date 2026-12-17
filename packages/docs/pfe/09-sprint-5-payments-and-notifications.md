# Chapter 8 — Sprint 5: Payments and notifications

## Introduction

This sprint completes the booking journey with online payment, which turns a held reservation into a confirmed booking (UC-03 — Confirm booking), and with the notifications that reduce no-shows: confirmations, reminders and alerts to the business. Payment supports two providers — ClicToPay for local cards in Tunisian dinars and Stripe for international cards — behind a single interface.

**Sprint goal:** *clients pay online, locally or internationally, and everyone is notified at the right time.*

**Duration:** 3 weeks.

## 8.1 Sprint backlog

| Story | Task | Estimate (h) |
|---|---|:---:|
| US-23 ClicToPay | `PaymentProvider` interface; ClicToPay adapter: payment registration, redirection, status check | 10 |
| US-24 Stripe | Stripe adapter: checkout session, signed webhook | 6 |
| | Payment confirmation: reservation → booking, idempotent | 5 |
| | Unpaid reservation released at expiry | 2 |
| US-25 Refunds | Refund according to the cancellation policy, through the original provider | 5 |
| US-26 Invoices | Invoice numbering, PDF generation | 4 |
| US-27 Client notifications | Email templates; confirmation; reminder 24 hours before | 6 |
| US-28 Business notifications | New and cancelled bookings, to the assigned staff and the managers | 3 |
| All | End-to-end tests with the providers' test modes | 7 |

## 8.2 Analysis

### 8.2.1 Use case diagram of the sprint

```mermaid
flowchart LR
    client([Client])
    provider([Payment provider])
    mail([Email service])
    clock([Scheduler])
    staff([Business staff])

    subgraph Billing and notifications
        p((Pay a reservation))
        r((Get refunded))
        i((Download an invoice))
        n((Receive a confirmation))
        m((Receive a reminder))
        b((Be notified of bookings))
    end

    client --> p
    client --> r
    client --> i
    client --> n
    client --> m
    staff --> b
    p --- provider
    r --- provider
    n --- mail
    m --- mail
    b --- mail
    clock --> m
```

*Figure 8.1 — Use case diagram of Sprint 5.*

### 8.2.2 Textual description: "Pay a reservation" (UC-03)

| | |
|---|---|
| **Actors** | Client; payment provider |
| **Precondition** | The client holds a `LOCKED` reservation that has not expired. |
| **Postcondition** | The payment is `CAPTURED`; the reservation is `CONVERTED` into a `CONFIRMED` booking; the client and the business are notified. |
| **Nominal scenario** | 1. The client chooses to pay; the system selects the provider from the currency or the client's choice. 2. The system creates a `PENDING` payment and asks the provider for a payment page. 3. The client is redirected and pays. 4. The provider notifies the result (webhook for Stripe, status check on return for ClicToPay). 5. The system verifies the notification, marks the payment `CAPTURED` and converts the reservation, in one transaction. 6. The system sends the confirmations. |
| **Alternatives** | 4a. Payment refused: payment `FAILED`; the client can retry while the reservation is held. 4b. The reservation expired before the payment completed: the payment is refunded automatically. 4c. The same notification arrives twice: the second one changes nothing (idempotence). |

### 8.2.3 Business rules

| ID | Rule |
|---|---|
| BR-PAY-01 | A business decides whether payment is required to confirm a booking. |
| BR-PAY-02 | The amount charged is computed by the server from the service's price, never taken from the client. |
| BR-PAY-03 | Provider notifications are accepted only if authenticated (Stripe signature; ClicToPay status checked with the provider). |
| BR-PAY-04 | Processing a provider notification twice has the same effect as processing it once. |
| BR-PAY-05 | A cancellation by the client within the policy is refunded in full; outside it, according to the business's refund percentage. A cancellation by the business is always refunded in full. |
| BR-NOT-01 | A confirmation is sent when a booking is confirmed, rescheduled or cancelled. |
| BR-NOT-02 | A reminder is sent 24 hours before each confirmed booking, once. |

## 8.3 Design

### 8.3.1 Provider abstraction

```mermaid
classDiagram
    class PaymentProvider {
        <<interface>>
        +createPayment(payment) PaymentRedirect
        +verifyNotification(request) ProviderEvent
        +refund(payment, amount) RefundResult
    }
    class ClicToPayProvider
    class StripeProvider
    class PaymentsService {
        +pay(reservationId) PaymentRedirect
        +handleEvent(event)
        +refund(bookingId)
    }
    PaymentProvider <|.. ClicToPayProvider
    PaymentProvider <|.. StripeProvider
    PaymentsService --> PaymentProvider : uses
```

*Figure 8.2 — Payment providers behind a common interface.*

`PaymentsService` holds the business logic (amounts, statuses, conversion of the reservation); each adapter only translates to its provider's API. Adding a provider means writing one adapter.

### 8.3.2 Sequence diagram: payment with Stripe

```mermaid
sequenceDiagram
    actor C as Client
    participant W as Web application
    participant P as PaymentsService
    participant S as Stripe
    participant DB as PostgreSQL

    C->>W: Pay
    W->>P: POST /reservations/:id/payments
    P->>DB: insert payment PENDING (amount computed by the server)
    P->>S: create checkout session
    S-->>P: session URL
    P-->>W: { redirectUrl }
    W->>S: redirect, the client pays
    S->>P: webhook checkout.session.completed (signed)
    P->>P: verify the signature
    P->>DB: BEGIN → payment CAPTURED, reservation CONVERTED, insert booking CONFIRMED → COMMIT
    P-->>S: 200
    S-->>W: redirect to the confirmation page
    P--)C: confirmation email
```

*Figure 8.3 — Paying a reservation with Stripe.*

### 8.3.3 State diagram: payment

```mermaid
stateDiagram-v2
    [*] --> PENDING : payment created
    PENDING --> CAPTURED : provider confirms
    PENDING --> FAILED : provider refuses
    PENDING --> AUTHORIZED : authorized, capture later
    AUTHORIZED --> CAPTURED : captured
    CAPTURED --> REFUNDED : refund
    FAILED --> [*]
    REFUNDED --> [*]
```

*Figure 8.4 — Life cycle of a payment.*

### 8.3.4 Notifications

Emails are sent by the `notifications` module through a provider-independent `Mailer` interface. Sending never blocks the request that triggers it: the triggering service records the notification and a background task delivers it. Reminders are found by a scheduled task running every 15 minutes, which selects confirmed bookings starting in the next 24 hours without a reminder sent.

## 8.4 Implementation

> *[Figure 8.5 — Screenshot of the payment choice (local card / international card).]*
>
> *[Figure 8.6 — Screenshot of the booking confirmation page.]*
>
> *[Figure 8.7 — Screenshot of the confirmation email.]*

## 8.5 Tests

| # | Test | Expected result |
|---|---|---|
| T5-01 | Successful Stripe test payment | Payment `CAPTURED`, booking `CONFIRMED`, confirmation email recorded |
| T5-02 | Refused test card | Payment `FAILED`, reservation still `LOCKED` until expiry |
| T5-03 | Webhook with an invalid signature | `400`, nothing changed |
| T5-04 | Same webhook received twice | One booking only |
| T5-05 | Payment completed after the reservation expired | Automatic refund |
| T5-06 | Client cancels outside the window with a 50% policy | Refund of 50% |
| T5-07 | Booking starting in 23 hours | One reminder, never two |

## 8.6 Sprint review and retrospective

> *[To complete at the end of the sprint.]*

## Conclusion

This sprint completed the booking journey with online payment through two providers behind a common interface, refunds that apply the business's policy, and notifications that keep clients and businesses informed. The last sprint gives owners and the administrator the views they need to run their activity.

---

[← Previous: Chapter 7 — Sprint 4](08-sprint-4-booking-engine.md) · [Contents](README.md) · [Next: Chapter 9 — Sprint 6 →](10-sprint-6-dashboards-and-administration.md)
