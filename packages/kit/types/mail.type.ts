/**
 * An email the API sends, in plain text and in HTML.
 * Mail clients show the HTML when they can, and the text otherwise.
 *
 * @example { to: 'ada@example.com', subject: 'Verify your email address', text: 'Hi Ada, ...', html: '<p>Hi Ada, ...</p>' }
 */
export interface MailMessage {
  to: string
  subject: string
  text: string
  html: string
}
