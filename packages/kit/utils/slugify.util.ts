/**
 * A name as it can appear in an address: lowercase letters, digits and single hyphens.
 * Accents are dropped, and anything else becomes a hyphen. Cut to 40 characters.
 *
 * @param name The name, e.g. a business's.
 * @returns The slug, or `''` for a name without any Latin letter or digit (e.g. in Arabic).
 * @example
 * slugify('Café Yasmine & Co') // 'cafe-yasmine-co'
 */
export const slugify = (name: string): string =>
  name
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 41)
    .replace(/^-/, '')
    .slice(0, 40)
    .replace(/-$/, '')
