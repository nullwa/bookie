import { html } from '../html.template.ts'
import { pageButton, pageLayout } from '../layouts/page.layout.ts'

/**
 * The page the email verification link opens, with a button back to the web app.
 *
 * @param verified Whether the link verified the address.
 * @param frontendUrl The web app's address (`MAIL_FRONTEND_URL`).
 * @returns A whole HTML document.
 */
export function emailVerificationPage(verified: boolean, frontendUrl: string): string {
  return verified
    ? pageLayout('Email verified', html`<p style="color:#4b5563">Your email address is verified. You can now sign in.</p>
<p>${pageButton('Sign in to Bookie', frontendUrl)}</p>`)
    : pageLayout('Link not valid', html`<p style="color:#4b5563">This link has expired or is not valid. Sign in to get a new one.</p>
<p>${pageButton('Go to Bookie', frontendUrl)}</p>`)
}
