import { html } from '../html.template.ts'
import type { SafeHtml } from '../html.template.ts'

/**
 * The frame of the few pages the API answers with itself (e.g. after an email link): a centered card.
 *
 * @param title The page title, also shown as its heading.
 * @param content What the page says, under the heading.
 * @returns A whole HTML document.
 */
export function pageLayout(title: string, content: SafeHtml): string {
  return html`<!DOCTYPE html>
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>${title} · Bookie</title>
      </head>
      <body style="margin:0;min-height:100vh;display:grid;place-items:center;font-family:system-ui,sans-serif;background:#f9fafb;color:#111827">
        <main style="max-width:28rem;padding:2rem;text-align:center">
          <h1 style="font-size:1.5rem">${title}</h1>
          ${content}
        </main>
      </body>
    </html> `.value
}

/**
 * A button-styled link for a page's main action.
 *
 * @param label The button's text.
 * @param href Where it leads.
 * @returns The link's markup.
 */
export function pageButton(label: string, href: string): SafeHtml {
  return html`<a href="${href}" style="display:inline-block;margin-top:0.5rem;padding:10px 18px;border-radius:6px;background:#111827;color:#ffffff;text-decoration:none">${label}</a>`
}
