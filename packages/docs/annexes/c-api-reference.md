# Annex C: API reference

This page lists the routes and who may call them. For the fields of each request and answer, with examples, open `/docs` on a running API, or load `/docs/openapi.json` in another tool.

## C.1 Conventions

- Answers are [wrapped](../chapters/04-architecture.md#46-answers) in `{ "success": true, "data": … }`.
- Send the access token as `Authorization: Bearer <token>`.
- Instants are ISO 8601 with an offset (`2026-03-14T09:00:00Z`), dates are `YYYY-MM-DD`, and times of day `HH:MM`.
- Lists by page take `page`, from 1, and answer with `page`, `perPage` and `total`.
- **⏱** marks routes limited to 5 requests a minute per IP address.

"Business" below means its owner, managers and staff, and only for the business they belong to.

## C.2 Authentication

| Route | Who | What it does |
| --- | --- | --- |
| `POST /auth/register` ⏱ | Anyone | Creates a client or owner account |
| `POST /auth/login` ⏱ | Anyone | Signs in with a password |
| `POST /auth/refresh` | Anyone | Swaps a refresh token for a new pair |
| `POST /auth/logout` | Anyone | Ends the session of a refresh token |
| `POST /auth/logout-all` | Signed in | Ends every session of the user |
| `GET /auth/me` | Signed in | The user's account |
| `GET /auth/sessions` | Signed in | The devices they are signed in on |
| `DELETE /auth/sessions/:id` | Signed in | Signs one out |
| `GET /auth/verify-email` | Anyone | Verifies an address; answers with a web page |
| `POST /auth/resend-verification` ⏱ | Anyone | Sends another verification link |
| `POST /auth/forgot-password` ⏱ | Anyone | Sends a password reset link |
| `POST /auth/reset-password` ⏱ | Anyone | Sets a new password with that link's token |
| `POST /auth/change-password` ⏱ | Signed in | Changes the password |
| `POST /auth/delete-account` ⏱ | Client, owner | Deletes the account |
| `GET /auth/google` | Anyone | Starts Google sign-in, in the browser |
| `GET /auth/google/callback` ⏱ | Google | Finishes it, and redirects to the web app |
| `POST /auth/google/link` ⏱ | Signed in | Prepares linking a Google account |
| `DELETE /auth/google` | Signed in | Unlinks it |

## C.3 Users

| Route | Who | What it does |
| --- | --- | --- |
| `PATCH /users/me` | Signed in | Changes their name, phone number or picture |
| `PUT /users/me/avatar` | Signed in | Uploads their picture |
| `GET /users` | Admin | Lists accounts; `search`, `role`, `page` |
| `POST /users/:id/deactivate` | Admin | Deactivates an account and signs it out |
| `POST /users/:id/reactivate` | Admin | Lets it sign in again |
| `PATCH /users/:id/plan` | Admin | Changes an owner's plan |

## C.4 Businesses

| Route | Who | What it does |
| --- | --- | --- |
| `GET /businesses` | Anyone | Lists businesses to book; `search`, `page` |
| `GET /businesses/:slug` | Anyone | The public page of one |
| `POST /businesses` | Owner | Creates one |
| `GET /businesses/mine` | Owner | Lists theirs |
| `GET /businesses/mine/:id` | Owner | Reads one, with its photos and staff |
| `PATCH /businesses/mine/:id` | Owner | Changes its profile or rules |
| `POST /businesses/mine/:id/pause` | Owner | Hides it and stops new bookings |
| `POST /businesses/mine/:id/resume` | Owner | Opens it again |
| `PUT /businesses/mine/:id/logo` | Owner | Uploads its logo |
| `DELETE /businesses/mine/:id/logo` | Owner | Removes it |
| `POST /businesses/mine/:id/photos` | Owner | Adds a photo |
| `PUT /businesses/mine/:id/photos` | Owner | Changes the order of the photos |
| `DELETE /businesses/mine/:id/photos/:photoId` | Owner | Removes one |
| `GET /businesses/mine/:id/customers` | Business | Lists its customers; `search`, `page` |
| `POST /businesses/mine/:id/customers/:customerId/block` | Owner, manager | Stops a customer from booking |
| `POST /businesses/mine/:id/customers/:customerId/unblock` | Owner, manager | Lets them book again |

## C.5 Staff

| Route | Who | What it does |
| --- | --- | --- |
| `GET /staff` | Business | Lists the staff; `businessId` |
| `GET /staff/me` | Manager, staff | Where the user works |
| `POST /staff` ⏱ | Owner, manager | Creates an account |
| `PATCH /staff/:id` | Owner | Changes a role |
| `POST /staff/:id/reset-password` ⏱ | Owner, manager | Sets a new password |
| `POST /staff/:id/deactivate` | Owner | Deactivates an account |
| `POST /staff/:id/reactivate` | Owner | Reactivates it |
| `DELETE /staff/:id` | Owner | Deletes it |

A manager only creates staff members, and only resets their passwords.

## C.6 Services

| Route | Who | What it does |
| --- | --- | --- |
| `GET /services` | Business | Lists services, hidden ones included; `businessId` |
| `GET /services/:id` | Business | Reads one |
| `POST /services` | Owner, manager | Creates one |
| `PATCH /services/:id` | Owner, manager | Changes it |
| `DELETE /services/:id` | Owner | Deletes it |

## C.7 Resources

| Route | Who | What it does |
| --- | --- | --- |
| `GET /resources/types` | Signed in | Lists the types |
| `POST /resources/types` | Admin, owner | Adds a type, or suggests one |
| `POST /resources/types/:id/approve` | Admin | Approves a suggestion |
| `PATCH /resources/types/:id` | Admin | Renames a type |
| `DELETE /resources/types/:id` | Admin | Deletes a type, or refuses a suggestion |
| `GET /resources` | Business | Lists the resources of a business; `businessId` |
| `POST /resources` | Owner, manager | Adds one |
| `PATCH /resources/:id` | Owner, manager | Changes its name or capacity |
| `DELETE /resources/:id` | Owner | Deletes it |

## C.8 Availability

| Route | Who | What it does |
| --- | --- | --- |
| `GET /availability` | Anyone | The free times of a service; `serviceId`, `date`, `staffId`, `guests` |
| `GET /availability/hours` | Business | The opening hours; `businessId` |
| `PUT /availability/hours` | Owner, manager | Replaces them |
| `GET /availability/blocked` | Business | The blocked times; `businessId` |
| `POST /availability/blocked` | Business | Blocks a time; staff only their own |
| `DELETE /availability/blocked/:id` | Business | Unblocks it; staff only their own |

## C.9 Bookings

| Route | Who | What it does |
| --- | --- | --- |
| `GET /bookings` | Signed in | Their bookings, or those of a business; see [Lists](../chapters/09-availability-and-bookings.md#99-lists) |
| `POST /bookings` | Signed in | Books |
| `PATCH /bookings/:id` | Customer, business | Moves or changes it |
| `POST /bookings/:id/confirm` | Business | Confirms it |
| `POST /bookings/:id/cancel` | Customer, business | Cancels it |
| `POST /bookings/:id/attendance` | Business | Says whether the customer came |

## C.10 Development

| Route | Who | What it does |
| --- | --- | --- |
| `POST /dev/seed` | Anyone | Replaces the fake data. Does not exist in production |

## C.11 Error codes

They are defined in `packages/kit/constants/api-error.constant.ts`, with these default messages. Some routes answer with a more precise message.

| Code | Status | Message |
| --- | :-: | --- |
| `BAD_REQUEST` | 400 | The request is invalid. |
| `VALIDATION_FAILED` | 400 | Some fields are invalid. |
| `WRONG_PASSWORD` | 400 | The current password is wrong. |
| `RESET_TOKEN_INVALID` | 400 | This password reset link has expired or was already used. Ask for a new one. |
| `PICTURE_INVALID` | 400 | Send a JPEG, PNG or WebP picture of 5 MB at most. |
| `UNAUTHORIZED` | 401 | You need to sign in. |
| `INVALID_CREDENTIALS` | 401 | Invalid email or password. |
| `PASSWORD_NOT_SET` | 401 | This account signs in with Google. Sign in with Google, or set a password with the link we just emailed you. |
| `GOOGLE_SIGN_IN_FAILED` | 401 | Google sign-in failed, try again. |
| `TOKEN_EXPIRED` | 401 | Your sign-in has expired. |
| `FORBIDDEN` | 403 | You are not allowed to do this. |
| `ACCOUNT_DEACTIVATED` | 403 | This account has been deactivated. |
| `EMAIL_NOT_VERIFIED` | 403 | Verify your email address before signing in: check your inbox for the link. |
| `CUSTOMER_BLOCKED` | 403 | This business doesn't take your bookings online. Contact it directly. |
| `NOT_FOUND` | 404 | This resource does not exist. |
| `GOOGLE_ACCOUNT_CONFLICT` | 409 | This email address is linked to another Google account. |
| `CONFLICT` | 409 | This conflicts with existing data. |
| `EMAIL_ALREADY_USED` | 409 | An account already exists with this email. |
| `PHONE_ALREADY_USED` | 409 | An account already exists with this phone number. |
| `PHONE_REQUIRED` | 409 | Add your phone number to your profile to book: the business needs it to reach you. |
| `SLOT_TAKEN` | 409 | This time slot is no longer available. |
| `BOOKING_LIMIT_REACHED` | 409 | You already have as many bookings to come as you can in this business. Contact it to book more. |
| `BUSINESS_LIMIT_REACHED` | 409 | Your plan doesn't allow another business. Move to the Enterprise plan to add more. |
| `PHOTO_LIMIT_REACHED` | 409 | This business has as many photos as it can. Delete one first. |
| `CURRENCY_LOCKED` | 409 | The currency can't change once the business has services: their prices are in it. |
| `TOO_MANY_REQUESTS` | 429 | Too many requests, try again later. |
| `INTERNAL_ERROR` | 500 | Something went wrong on our side, try again later. |

---

[← Annex B](b-configuration.md) · [Contents](../README.md) · [Annex D →](d-glossary.md)
