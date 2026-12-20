/**
 * HTML that is safe to put in a page or an email as is: escaped text, or markup built with {@link html}.
 * {@link html} inserts it without escaping it again, so templates can be nested.
 */
export class SafeHtml {
  /**
   * Wraps markup already known to be safe.
   *
   * @param value The markup.
   */
  constructor(readonly value: string) {}

  /**
   * The markup, so a {@link SafeHtml} also works in a plain string.
   *
   * @returns The markup.
   */
  toString(): string {
    return this.value
  }
}

/**
 * Builds HTML from a template literal, escaping every value put in it.
 * A value is escaped unless it's already {@link SafeHtml} (e.g. another `html` template); a list is
 * joined; `null`, `undefined` and `false` print nothing. So a user's name can't inject markup.
 *
 * @param strings The literal parts of the template.
 * @param values The values put between them.
 * @returns The markup.
 * @example
 * html`<p>Hi ${user.firstName},</p>` // <p>Hi &#60;b&#62;Ada&#60;/b&#62;,</p> for the name `<b>Ada</b>`
 */
export function html(strings: TemplateStringsArray, ...values: unknown[]): SafeHtml {
  return new SafeHtml(strings.reduce((markup, string, index) => markup + string + (index < values.length ? toMarkup(values[index]) : ''), ''))
}

/**
 * Escapes text for HTML, so it shows as typed.
 *
 * @param text The text to escape.
 * @returns The text with `&`, `<`, `>`, `"` and `'` escaped.
 */
export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`)
}

/**
 * The markup of one value put in an {@link html} template.
 *
 * @param value The value.
 * @returns Its markup: as is for {@link SafeHtml}, escaped for anything else.
 */
function toMarkup(value: unknown): string {
  if (value instanceof SafeHtml) return value.value
  if (Array.isArray(value)) return value.map(toMarkup).join('')
  if (value === null || value === undefined || value === false) return ''
  return escapeHtml(String(value))
}
