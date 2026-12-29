import { BOOKING_CANCEL_GRACE, BOOKING_CHANGE_NOTICE } from '../../constants/booking.constant.ts'
import type { Booking } from '../../types/booking.type.ts'
import type { BookingMailKind, LinkMailOptions, MailMessage } from '../../types/mail.type.ts'
import type { User } from '../../types/user.type.ts'
import { formatDuration } from '../../utils/format-duration.util.ts'
import { zonedText } from '../../utils/zoned-time.util.ts'
import { actionMail } from '../layouts/mail.layout.ts'

/**
 * The email that tells a customer what happened to their booking.
 * Times are in the business's time zone. One booked too late to be moved says how long it can be cancelled.
 * While the business hasn't confirmed it and it starts soon, it says to check with them first. The reminder gives the
 * address, and a booking the business cancelled its reason, if it gave one.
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
  const notice = formatDuration(booking.changeNotice * 3_600)
  const ahead = Date.parse(booking.startsAt) - Date.parse(booking.createdAt)
  const isLate = (kind === 'received' || kind === 'confirmed') && ahead < booking.changeNotice * 3_600_000
  const isSoon = kind === 'received' && ahead < BOOKING_CHANGE_NOTICE * 1000
  const check = `Check with them before you come${business.phone ? `: ${business.phone}` : ''}.`
  const { subject, intro } = {
    received: { subject: 'Booking received', intro: `We received your booking: ${details} ${business.name} has to confirm it: we'll email you when they do.${isSoon ? ` It starts soon. ${check}` : ''}` },
    confirmed: { subject: 'Booking confirmed', intro: `Your booking is confirmed: ${details}` },
    moved: { subject: 'Booking changed', intro: `${business.name} changed your booking. It is now: ${details}` },
    cancelled: { subject: 'Booking cancelled', intro: `${business.name} cancelled your booking: ${details}${booking.cancelReason ? ` Their reason: ${booking.cancelReason}` : ''}` },
    reminder: { subject: 'Booking reminder', intro: `Your booking is soon: ${details}${business.address ? ` Address: ${business.address}.` : ''}` },
    unconfirmed: { subject: 'Booking not confirmed yet', intro: `${business.name} hasn't confirmed your booking yet: ${details} ${check}` },
  }[kind]
  const change = isLate ? `You can cancel it in Bookie for ${formatDuration(BOOKING_CANCEL_GRACE)} after booking it. Later, contact the business.` : `You can move or cancel it in Bookie up to ${notice} before it starts.${kind === 'reminder' ? ` Later, contact the business${business.phone ? `: ${business.phone}` : ''}.` : ''}`
  const footnote = { cancelled: 'You can book another time in Bookie.', unconfirmed: `It starts in less than ${formatDuration(BOOKING_CHANGE_NOTICE)}: contact the business to change or cancel it.` }
  return actionMail(user, { subject: `${subject}: ${business.name}`, intro, action: 'Open Bookie', ignore: kind === 'cancelled' || kind === 'unconfirmed' ? footnote[kind] : change }, options)
}
