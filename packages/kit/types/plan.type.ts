import type { PLANS } from '../constants/plan.constant.ts'

/**
 * One of {@link PLANS}, e.g. `'standard'`.
 */
export type Plan = (typeof PLANS)[number]
