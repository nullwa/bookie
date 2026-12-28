import type { CURRENCIES } from '../constants/currency.constant.ts'

/**
 * One of {@link CURRENCIES}, e.g. `'TND'`.
 */
export type Currency = (typeof CURRENCIES)[number]
