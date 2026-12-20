import type { MailMessage, VerificationMailOptions } from '../../types/mail.type.ts'
import type { User } from '../../types/user.type.ts'
import { formatDuration } from '../../utils/format-duration.util.ts'
import { html } from '../html.template.ts'
import { mailButton, mailLayout, mailSupportLines } from '../layouts/mail.layout.ts'

/**
 * The email with the link that verifies a new account's address.
 *
 * @param user Who to write to.
 * @param options The link, how long it works (in seconds), and the support address.
 * @returns The email, in plain text and HTML.
 */
export function verificationMail(user: Pick<User, 'email' | 'firstName'>, { link, validFor, supportEmail }: VerificationMailOptions): MailMessage {
  const subject = 'Verify your email address'
  const footnote = `The link works for ${formatDuration(validFor)}. If you didn't create an account, ignore this email.`

  return {
    to: user.email,
    subject,
    text: [`Hi ${user.firstName},`, '', 'Open this link to verify your email address and finish creating your Bookie account:', link, '', footnote, ...mailSupportLines(supportEmail)].join('\n'),
    html: mailLayout(
      subject,
      html`<p>Hi ${user.firstName},</p>
<p>Verify your email address to finish creating your Bookie account:</p>
<p>${mailButton('Verify my email', link)}</p>
<p style="color:#6b7280">${footnote}</p>`,
      supportEmail
    ),
  }
}
