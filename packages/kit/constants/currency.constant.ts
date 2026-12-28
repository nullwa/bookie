/**
 * Every currency a business can price its services in, by ISO 4217 code.
 */
export const CURRENCIES = ['TND', 'EUR', 'USD'] as const

/**
 * How many decimals each currency has, which gives the unit its prices are stored in.
 * A price is a whole number of the smallest unit: `25000` millimes is 25 TND, `2500` cents is 25 EUR.
 * Divide by `10 ** CURRENCY_DECIMALS[currency]` to show it.
 */
export const CURRENCY_DECIMALS = {
  TND: 3,
  EUR: 2,
  USD: 2,
} as const satisfies Record<(typeof CURRENCIES)[number], number>
