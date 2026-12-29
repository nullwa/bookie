import { BOOKING_CANCEL_GRACE, BOOKING_CHANGE_NOTICE } from '../../constants/booking.constant.ts'
import type { Booking } from '../../types/booking.type.ts'
import type { BookingMailKind, LinkMailOptions, MailMessage } from '../../types/mail.type.ts'
import type { User } from '../../types/user.type.ts'
import { formatDuration } from '../../utils/format-duration.util.ts'
import { zonedText } from '../../utils/zoned-time.util.ts'
import { actionMail } from '../layouts/mail.layout.ts'

/**
 * The email that tells a customer what happened to their booking.
 * Times are in the business's time zone. One received too late to be moved says how long it can be cancelled.
 *
 * @param user The customer.
 * @param kind What happened.
 * @param booking The booking, as it is now.
 * @param options The link to the web app, and the support address.
 * @returns The email, in plain text and HTML.
 */
export function bookingMail(user: Pick<User, 'email' | 'firstName'>, kind: BookingMailKind, booking: Booking, options: LinkMailOptions): MailMessage {
  const { business, service, staff, guests } = booking
  const details = `${service.name} at ${business.name}${staff ? `, with ${staff.firstName} ${staff.lastName}` : ''}${guests ? `, for ${guests} ${guests === 1 ? 'guest' : 'guests'}` : ''}, on ${zonedText(booking.startsAt, business.timezone)}.`
  const { subject, intro } = {
    received: { subject: 'Booking received', intro: `We received your booking: ${details} Unless the business cancels it, it will be confirmed by ${zonedText(booking.confirmsAt, business.timezone)}.` },
    confirmed: { subject: 'Booking confirmed', intro: `Your booking is confirmed: ${details}` },
    moved: { subject: 'Booking changed', intro: `${business.name} changed your booking. It is now: ${details}` },
    cancelled: { subject: 'Booking cancelled', intro: `${business.name} cancelled your booking: ${details}` },
  }[kind]
  const isLate = kind === 'received' && Date.parse(booking.startsAt) - Date.parse(booking.createdAt) < BOOKING_CHANGE_NOTICE * 1000
  const change = isLate ? `It starts soon: you can cancel it in Bookie for ${formatDuration(BOOKING_CANCEL_GRACE)} after booking it. Later, contact the business.` : `You can move or cancel it in Bookie up to ${formatDuration(BOOKING_CHANGE_NOTICE)} before it starts.`
  return actionMail(user, { subject: `${subject}: ${business.name}`, intro, action: 'Open Bookie', ignore: kind === 'cancelled' ? 'You can book another time in Bookie.' : change }, options)
}
