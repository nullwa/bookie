import type { LinkMailOptions, MailMessage } from '../../types/mail.type.ts'
import type { User } from '../../types/user.type.ts'
import { actionMail } from '../layouts/mail.layout.ts'

/**
 * The email with the link that verifies a new account's address.
 *
 * @param user Who to write to.
 * @param options The link, how long it works (in seconds), and the support address.
 * @returns The email, in plain text and HTML.
 */
export function verificationMail(user: Pick<User, 'email' | 'firstName'>, options: LinkMailOptions): MailMessage {
  return actionMail(
    user,
    {
      subject: 'Verify your email address',
      intro: 'Verify your email address to finish creating your Bookie account:',
      action: 'Verify my email',
      ignore: "If you didn't create an account, ignore this email.",
    },
    options
  )
}
