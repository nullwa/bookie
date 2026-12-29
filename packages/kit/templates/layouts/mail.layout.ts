import type { ActionMailContent, LinkMailOptions, MailMessage } from '../../types/mail.type.ts'
import type { User } from '../../types/user.type.ts'
import { formatDuration } from '../../utils/format-duration.util.ts'
import { html } from '../html.template.ts'
import type { SafeHtml } from '../html.template.ts'

/**
 * The frame of every email: a narrow column, Bookie's name and the support address at the bottom.
 * Styles are inline, since many mail clients drop `<style>` tags.
 *
 * @param title The email's subject, as the document title.
 * @param content The body of the email.
 * @param supportEmail Where users can write for help; nothing is shown without it.
 * @returns A whole HTML document.
 */
export function mailLayout(title: string, content: SafeHtml, supportEmail?: string): string {
  return html`<!DOCTYPE html>
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>${title}</title>
      </head>
      <body style="margin:0;padding:24px;background:#f9fafb;font-family:system-ui,sans-serif;color:#111827">
        <div style="max-width:32rem;margin:0 auto;padding:24px;border-radius:8px;background:#ffffff">${content}</div>
        <p style="max-width:32rem;margin:16px auto 0;font-size:12px;color:#9ca3af;text-align:center">Bookie${supportEmail && html` · Questions? Write to <a href="mailto:${supportEmail}" style="color:#6b7280">${supportEmail}</a>`}</p>
      </body>
    </html> `.value
}

/**
 * A button-styled link for an email's main action.
 *
 * @param label The button's text.
 * @param href Where it leads.
 * @returns The link's markup.
 */
export function mailButton(label: string, href: string): SafeHtml {
  return html`<a href="${href}" style="display:inline-block;padding:10px 18px;border-radius:6px;background:#111827;color:#ffffff;text-decoration:none">${label}</a>`
}

/**
 * The plain-text version of the support line at the bottom of every email.
 *
 * @param supportEmail Where users can write for help.
 * @returns The line, or an empty list without an address, to spread into the text's lines.
 */
export function mailSupportLines(supportEmail?: string): string[] {
  return supportEmail ? ['', `Questions? Write to ${supportEmail}`] : []
}

/**
 * An email whose point is one link, in plain text and HTML: a greeting, the intro, a list if any, a button, how long
 * the link works (when it expires), and what to do if the user didn't ask for it.
 *
 * @param user Who to write to.
 * @param content The wording: subject, intro, button text, and the line for those who didn't ask.
 * @param options The link, how long it works (in seconds), and the support address.
 * @returns The email.
 */
export function actionMail(user: Pick<User, 'email' | 'firstName'>, { subject, intro, items = [], action, ignore }: ActionMailContent, { link, validFor, supportEmail }: LinkMailOptions): MailMessage {
  const footnote = validFor === undefined ? ignore : `The link works for ${formatDuration(validFor)}. ${ignore}`
  return {
    to: user.email,
    subject,
    text: [`Hi ${user.firstName},`, '', intro, ...items.map((item) => `- ${item}`), link, '', footnote, ...mailSupportLines(supportEmail)].join('\n'),
    html: mailLayout(
      subject,
      html`<p>Hi ${user.firstName},</p>
<p>${intro}</p>
${items.length > 0 && html`<ul>${items.map((item) => html`<li>${item}</li>`)}</ul>`}
<p>${mailButton(action, link)}</p>
<p style="color:#6b7280">${footnote}</p>`,
      supportEmail
    ),
  }
}
