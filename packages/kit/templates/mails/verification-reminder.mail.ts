import type { LinkMailOptions, MailMessage } from '../../types/mail.type.ts'
import type { User } from '../../types/user.type.ts'
import { actionMail } from '../layouts/mail.layout.ts'

/**
 * The email that reminds a client to verify their address, before an unused account is deleted.
 * A new link, like `verificationMail`'s.
 *
 * @param user Who to write to.
 * @param options The link, how long it works (in seconds), and the support address.
 * @returns The email, in plain text and HTML.
 */
export function verificationReminderMail(user: Pick<User, 'email' | 'firstName'>, options: LinkMailOptions): MailMessage {
  return actionMail(
    user,
    {
      subject: 'Reminder: verify your email address',
      intro: "Your email address isn't verified yet. Verify it to keep your Bookie account: one that isn't verified is deleted soon if it isn't used.",
      action: 'Verify my email',
      ignore: "If you didn't create an account, ignore this email.",
    },
    options
  )
}
