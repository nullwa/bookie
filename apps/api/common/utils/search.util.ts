/**
 * The pattern that finds words anywhere in a text, for `LIKE` and `ILIKE`.
 *
 * @param words The words, as someone typed them: `%` and `_` are looked for as they are.
 * @returns The pattern.
 * @example containing('50%') // '%50\\%%'
 */
export const containing = (words: string): string => `%${words.replace(/[\\%_]/g, '\\$&')}%`
