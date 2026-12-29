import type { AVAILABILITY_TYPES } from '../constants/availability.constant.ts'
import type { Booking } from './booking.type.ts'

//#region Kinds

/**
 * One of {@link AVAILABILITY_TYPES}: weekly hours, or a blocked time.
 */
export type AvailabilityType = (typeof AVAILABILITY_TYPES)[number]

//#endregion

//#region Opening hours

/**
 * A stretch of time open each week, from one day.
 * `weekday` goes from `1` (Monday) to `7` (Sunday). The times are `HH:MM`, in the business's time zone;
 * `24:00` closes at midnight. It closes the next day when `closesAt` isn't later than `opensAt`. A day with a break
 * has two ranges, a closed day none.
 *
 * @example { weekday: 1, opensAt: '09:00', closesAt: '12:30' }
 * @example { weekday: 5, opensAt: '18:00', closesAt: '02:00' }
 */
export interface OpeningRange {
  weekday: number
  opensAt: string
  closesAt: string
}

/**
 * The week of a business, from Monday. It is closed all week without `hours`.
 * `bookings` are those to come that aren't within these hours anymore: they stay until the business moves or
 * cancels them.
 *
 * @example { businessId: 1, hours: [{ weekday: 1, opensAt: '09:00', closesAt: '17:00' }], bookings: [] }
 */
export interface OpeningHours {
  businessId: number
  hours: OpeningRange[]
  bookings: Booking[]
}

//#endregion

//#region Blocked time

/**
 * A time blocked in a business's calendar, which nobody can book.
 * It is for one person (`staffId`, their `id` in the staff list), for one resource (`resourceId`), or for the
 * whole business when both are `null`. Dates are ISO 8601 strings, in UTC.
 *
 * A `weekly` one comes back every week at the same time, from `startsAt` on. `bookings` are those to come
 * that were made before it: they stay until the business moves or cancels them. For an owner's own time, the owner
 * also sees those in their other businesses.
 *
 * @example { id: 1, businessId: 1, staffId: 3, resourceId: null, startsAt: '2027-01-04T13:00:00.000Z', endsAt: '2027-01-04T14:00:00.000Z', weekly: false, reason: 'Dentist', bookings: [], createdAt: '2026-12-28T10:00:00.000Z' }
 */
export interface BlockedTime {
  id: number
  businessId: number
  staffId: number | null
  resourceId: number | null
  startsAt: string
  endsAt: string
  weekly: boolean
  reason: string | null
  bookings: Booking[]
  createdAt: string
}

//#endregion

//#region Availability

/**
 * A time a service can start, and the people free to perform it then (`id` in the staff list).
 * For a service that takes a resource, one is free too; `staffIds` is empty if nobody performs it.
 * Dates are ISO 8601 strings, in UTC.
 *
 * @example { startsAt: '2027-01-04T08:00:00.000Z', endsAt: '2027-01-04T08:45:00.000Z', staffIds: [1, 3] }
 */
export interface Slot {
  startsAt: string
  endsAt: string
  staffIds: number[]
}

/**
 * The times a service can start on a date, earliest first.
 * They start on `date`, a day in the business's time zone: a night open until 02:00 gives its last ones on the next
 * date. `timezone` is that time zone, which is also the one to show the times in.
 */
export interface Availability {
  serviceId: number
  date: string
  timezone: string
  slots: Slot[]
}

//#endregion

//#region Calendar

/**
 * A stretch of time, used by the API to work out who is free.
 * A booking followed by a break takes its person and resource until `busyUntil`; without it, until `endsAt`.
 *
 * @example { startsAt: new Date('2027-01-04T08:00:00Z'), endsAt: new Date('2027-01-04T09:00:00Z') }
 */
export interface Period {
  startsAt: Date
  endsAt: Date

  /**
   * When the break after it ends, if there is one. Only other bookings must wait for it.
   */
  busyUntil?: Date | null
}

/**
 * What a booking asks for, besides its service and time.
 * `staffId` and `resourceId` are the only person or resource it may take; `preferredResourceId` is the resource to keep
 * if it's still free, rather than the smallest. `guests` is how many people a
 * resource is for, `1` unless given. `isAnyTime` is `true` to start whenever someone is free, open or not, as the business
 * may; `false`, unless given, for one of the times offered to customers. `exceptBookingId` is the booking being moved, whose own time counts as free;
 * `keptPeriod` is the time it keeps when only something else changes, whatever the service lasts now.
 *
 * @example { guests: 4, exceptBookingId: 12 }
 */
export interface SlotOptions {
  staffId?: number
  resourceId?: number
  preferredResourceId?: number
  guests?: number
  isAnyTime?: boolean
  exceptBookingId?: number

  /**
   * The time to keep as it is, rather than work it out from the service.
   */
  keptPeriod?: Period
}

/**
 * A booking nobody has taken yet, and who must hold it from now on (`id` in the staff list).
 *
 * @example { bookingId: 12, staffId: 3 }
 */
export interface BookingMove {
  bookingId: number
  staffId: number
}

//#endregion
