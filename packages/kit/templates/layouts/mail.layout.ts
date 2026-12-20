import { html } from '../html.template.ts'
import type { SafeHtml } from '../html.template.ts'

/**
 * The frame of every email: a narrow column, Bookie's name at the bottom.
 * Styles are inline, since many mail clients drop `<style>` tags.
 *
 * @param title The email's subject, as the document title.
 * @param content The body of the email.
 * @returns A whole HTML document.
 */
export function mailLayout(title: string, content: SafeHtml): string {
  return html`<!DOCTYPE html>
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>${title}</title>
      </head>
      <body style="margin:0;padding:24px;background:#f9fafb;font-family:system-ui,sans-serif;color:#111827">
        <div style="max-width:32rem;margin:0 auto;padding:24px;border-radius:8px;background:#ffffff">${content}</div>
        <p style="max-width:32rem;margin:16px auto 0;font-size:12px;color:#9ca3af;text-align:center">Bookie</p>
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
