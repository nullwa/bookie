import type { LinkMailOptions, MailMessage } from '../../types/mail.type.ts'
import type { User } from '../../types/user.type.ts'
import { actionMail } from '../layouts/mail.layout.ts'

/**
 * The email that tells a user their password was just changed (with a reset link or while signed in).
 * If they didn't do it, its button leads them to reset it.
 *
 * @param user Who to write to.
 * @param options The link to the web app's "forgot password" page, and the support address.
 * @returns The email, in plain text and HTML.
 */
export function passwordChangedMail(user: Pick<User, 'email' | 'firstName'>, options: LinkMailOptions): MailMessage {
  return actionMail(
    user,
    {
      subject: 'Your password was changed',
      intro: "Your Bookie password was just changed, and you were signed out of your other devices. If it wasn't you, reset it now:",
      action: 'Reset my password',
      ignore: 'If it was you, there is nothing to do.',
    },
    options
  )
}
