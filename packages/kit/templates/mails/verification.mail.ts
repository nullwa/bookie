import type { MailMessage } from '../../types/mail.type.ts'
import type { User } from '../../types/user.type.ts'
import { html } from '../html.template.ts'
import { mailButton, mailLayout } from '../layouts/mail.layout.ts'

/**
 * The email with the link that verifies a new account's address.
 *
 * @param user Who to write to.
 * @param link The verification link, token included.
 * @param validHours How many hours the link works.
 * @returns The email, in plain text and HTML.
 */
export function verificationMail(user: Pick<User, 'email' | 'firstName'>, link: string, validHours: number): MailMessage {
  const subject = 'Verify your email address'
  const validity = validHours === 1 ? '1 hour' : `${validHours} hours`
  const footnote = `The link works for ${validity}. If you didn't create an account, ignore this email.`

  return {
    to: user.email,
    subject,
    text: [`Hi ${user.firstName},`, '', 'Open this link to verify your email address and finish creating your Bookie account:', link, '', footnote].join('\n'),
    html: mailLayout(
      subject,
      html`<p>Hi ${user.firstName},</p>
<p>Verify your email address to finish creating your Bookie account:</p>
<p>${mailButton('Verify my email', link)}</p>
<p style="color:#6b7280">${footnote}</p>`
    ),
  }
}
