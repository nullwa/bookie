import type { LinkMailOptions, MailMessage } from '../../types/mail.type.ts'
import type { User } from '../../types/user.type.ts'
import { actionMail } from '../layouts/mail.layout.ts'

/**
 * The email that tells a user their account was just deleted, at their request.
 * The last one they get: the account is already gone.
 *
 * @param user Who to write to, as they were before the deletion.
 * @param options The link to the web app, and the support address.
 * @returns The email, in plain text and HTML.
 */
export function accountDeletedMail(user: Pick<User, 'email' | 'firstName'>, options: LinkMailOptions): MailMessage {
  return actionMail(
    user,
    {
      subject: 'Your account was deleted',
      intro: 'Your Bookie account was just deleted, as you asked, and you were signed out everywhere. You can create a new one with this address at any time:',
      action: 'Open Bookie',
      ignore: "If it wasn't you, someone knows your password: change it wherever else you use it.",
    },
    options
  )
}
