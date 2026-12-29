import type { LinkMailOptions, MailMessage } from '../../types/mail.type.ts'
import type { User } from '../../types/user.type.ts'
import { zonedText } from '../../utils/zoned-time.util.ts'
import { actionMail } from '../layouts/mail.layout.ts'

/**
 * The email that warns an owner that their paused business will be deleted.
 * The time is in the business's time zone.
 *
 * @param owner The owner of the business.
 * @param business Its name, its time zone, and when it will be deleted, as an ISO 8601 string.
 * @param options The link to the web app, and the support address.
 * @returns The email, in plain text and HTML.
 */
export function businessDeletionMail(owner: Pick<User, 'email' | 'firstName'>, { name, timezone, deletesAt }: { name: string; timezone: string; deletesAt: string }, options: LinkMailOptions): MailMessage {
  const intro = `${name} is paused. It will be deleted for good on ${zonedText(deletesAt, timezone)}, with the accounts of its staff, or once its last booking is over if it still has some. To keep it, resume it before then.`
  return actionMail(owner, { subject: `Your business will be deleted: ${name}`, intro, action: 'Open Bookie', ignore: 'If you want it deleted, there is nothing to do.' }, options)
}
