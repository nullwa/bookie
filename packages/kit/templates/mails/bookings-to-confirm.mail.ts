import type { Booking } from '../../types/booking.type.ts'
import type { LinkMailOptions, MailMessage } from '../../types/mail.type.ts'
import type { User } from '../../types/user.type.ts'
import { zonedText } from '../../utils/zoned-time.util.ts'
import { actionMail } from '../layouts/mail.layout.ts'

/**
 * How many bookings the email lists; the others are only counted.
 */
const LISTED = 20

/**
 * The email that reminds a business of the bookings it hasn't confirmed, all in one.
 * Times are in the business's time zone.
 *
 * @param owner The owner of the business.
 * @param bookings The bookings, by date: at least one, all of the same business.
 * @param options The link to the web app, and the support address.
 * @returns The email, in plain text and HTML.
 */
export function bookingsToConfirmMail(owner: Pick<User, 'email' | 'firstName'>, bookings: Booking[], options: LinkMailOptions): MailMessage {
  const { business } = bookings[0]!
  const count = `${bookings.length} ${bookings.length === 1 ? 'booking' : 'bookings'}`
  const items = bookings.slice(0, LISTED).map(({ service, customer, startsAt }) => `${service.name} for ${customer.firstName} ${customer.lastName}, on ${zonedText(startsAt, business.timezone)}`)
  if (bookings.length > LISTED) items.push(`And ${bookings.length - LISTED} more`)
  return actionMail(owner, { subject: `${count} to confirm: ${business.name}`, intro: `${count} at ${business.name} ${bookings.length === 1 ? 'waits' : 'wait'} for you or your staff to confirm or cancel:`, items, action: 'Open Bookie', ignore: "We'll remind you until they are all confirmed or cancelled." }, options)
}
