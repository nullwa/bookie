import type { LinkMailOptions, MailMessage } from '../../types/mail.type.ts'
import type { User } from '../../types/user.type.ts'
import { actionMail } from '../layouts/mail.layout.ts'

/**
 * The email with the link that lets a user who signs in with Google choose a first password.
 * The same link as a reset (`passwordResetMail` has the wording for an account with a password).
 *
 * @param user Who to write to.
 * @param options The link, how long it works (in seconds), and the support address.
 * @returns The email, in plain text and HTML.
 */
export function passwordSetupMail(user: Pick<User, 'email' | 'firstName'>, options: LinkMailOptions): MailMessage {
  return actionMail(
    user,
    {
      subject: 'Set your password',
      intro: 'Your Bookie account signs in with Google. To sign in with your email and a password too, choose one:',
      action: 'Choose a password',
      ignore: "The link works once. If you didn't ask for it, ignore this email: you still sign in with Google.",
    },
    options
  )
}
