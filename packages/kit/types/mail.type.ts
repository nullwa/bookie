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
 * What an email with a link needs besides the user: the link, how long it works, the support address.
 * `validFor` is in seconds, as the duration variables give it (e.g. `AUTH_EMAIL_VERIFICATION_TTL`); leave
 * it out for a link that doesn't expire.
 *
 * @example { link: 'http://localhost:4000/auth/verify-email?token=eyJhbGciOi...', validFor: 86400, supportEmail: 'support@bookie.tn' }
 */
export interface LinkMailOptions {
  link: string
  validFor?: number
  supportEmail?: string
}

/**
 * What a customer is emailed about their booking: it was received, confirmed, the business moved or
 * cancelled it, it is the next day (`reminder`), or it starts soon and the business hasn't confirmed it (`unconfirmed`).
 */
export type BookingMailKind = 'received' | 'confirmed' | 'moved' | 'cancelled' | 'reminder' | 'unconfirmed'

/**
 * The wording of an email whose point is one link (verify an address, reset a password).
 * `intro` leads to the button, with a list of `items` in between if there are some, `action` is the button's text, `ignore` says what to do if the user
 * didn't ask for the email.
 *
 * @example { subject: 'Reset your password', intro: 'Choose a new password for your Bookie account:', action: 'Choose a new password', ignore: "If you didn't ask for it, ignore this email: your password stays the same." }
 */
export interface ActionMailContent {
  subject: string
  intro: string
  items?: string[]
  action: string
  ignore: string
}
