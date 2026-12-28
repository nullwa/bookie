import type { AVAILABILITY_TYPES } from '../constants/availability.constant.ts'

//#region Kinds

/**
 * One of {@link AVAILABILITY_TYPES}: weekly hours, or a blocked time.
 */
export type AvailabilityType = (typeof AVAILABILITY_TYPES)[number]

//#endregion

//#region Opening hours

/**
 * A stretch of time open each week, on one day.
 * `weekday` goes from `1` (Monday) to `7` (Sunday). The times are `HH:MM`, in the business's time zone;
 * `24:00` closes at midnight. A day with a break has two ranges, a closed day none.
 *
 * @example { weekday: 1, opensAt: '09:00', closesAt: '12:30' }
 */
export interface OpeningRange {
  weekday: number
  opensAt: string
  closesAt: string
}

/**
 * The week of a business, from Monday. It is closed all week without `hours`.
 *
 * @example { businessId: 1, hours: [{ weekday: 1, opensAt: '09:00', closesAt: '17:00' }] }
 */
export interface OpeningHours {
  businessId: number
  hours: OpeningRange[]
}

//#endregion

//#region Blocked time

/**
 * A time blocked in a business's calendar, which nobody can book.
 * `staffId` is the person it is for (`id` in the staff list), or `null` for the whole business. Dates are
 * ISO 8601 strings, in UTC.
 *
 * @example { id: 1, businessId: 1, staffId: 3, startsAt: '2027-01-04T13:00:00.000Z', endsAt: '2027-01-04T14:00:00.000Z', reason: 'Dentist', createdAt: '2026-12-28T10:00:00.000Z' }
 */
export interface BlockedTime {
  id: number
  businessId: number
  staffId: number | null
  startsAt: string
  endsAt: string
  reason: string | null
  createdAt: string
}

//#endregion

//#region Availability

/**
 * A time a service can start, and the people free to perform it then (`id` in the staff list).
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
 * `date` is a day in the business's time zone, `timezone`, which is also the one to show the times in.
 */
export interface Availability {
  serviceId: number
  date: string
  timezone: string
  slots: Slot[]
}

//#endregion
