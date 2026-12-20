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

/**
 * What the verification email needs besides the user.
 * `validFor` is in seconds, as `AUTH_EMAIL_VERIFICATION_TTL` gives it.
 *
 * @example { link: 'http://localhost:4000/auth/verify-email?token=eyJhbGciOi...', validFor: 86400, supportEmail: 'support@bookie.tn' }
 */
export interface VerificationMailOptions {
  link: string
  validFor: number
  supportEmail?: string
}
