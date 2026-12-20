import type { LinkMailOptions, MailMessage } from '../../types/mail.type.ts'
import type { User } from '../../types/user.type.ts'
import { actionMail } from '../layouts/mail.layout.ts'

/**
 * The email with the link that lets a user choose a new password.
 *
 * @param user Who to write to.
 * @param options The link, how long it works (in seconds), and the support address.
 * @returns The email, in plain text and HTML.
 */
export function passwordResetMail(user: Pick<User, 'email' | 'firstName'>, options: LinkMailOptions): MailMessage {
  return actionMail(
    user,
    {
      subject: 'Reset your password',
      intro: 'Choose a new password for your Bookie account:',
      action: 'Choose a new password',
      ignore: "The link works once. If you didn't ask for it, ignore this email: your password stays the same.",
    },
    options
  )
}
