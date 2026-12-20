import { html } from '../html.template.ts'
import { pageLayout } from '../layouts/page.layout.ts'

/**
 * The page the email verification link opens.
 *
 * @param verified Whether the link verified the address.
 * @returns A whole HTML document.
 */
export function emailVerificationPage(verified: boolean): string {
  return verified ?
      pageLayout('Email verified', html`<p style="color:#4b5563">Your email address is verified. You can now sign in to Bookie.</p>`)
    : pageLayout('Link not valid', html`<p style="color:#4b5563">This link has expired or is not valid. Sign in to Bookie to get a new one.</p>`)
}
