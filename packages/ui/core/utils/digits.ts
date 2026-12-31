//#region Digits

/**
 * Writes Arabic and Persian digits as 0 to 9.
 * An Arabic keyboard types `٠` to `٩` and a Persian one `۰` to `۹`, which JavaScript doesn't read as numbers. Everything
 * else stays as it is, and so does the length.
 *
 * @param text The text typed or pasted.
 * @returns The text, with only 0 to 9 as digits.
 *
 * @example
 * latinDigits('٣١/١٢/٢٠٢٦') // '31/12/2026'
 */
export const latinDigits = (text: string) => text.replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (digit) => String(digit.charCodeAt(0) & 0xf))

//#endregion
