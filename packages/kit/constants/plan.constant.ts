import type { Plan } from '../types/plan.type.ts'

/**
 * Every plan an owner can be on, from least to most.
 * - `standard`: what every account starts with.
 * - `enterprise`: the highest one, agreed with the customer and given by an administrator.
 */
export const PLANS = ['standard', 'enterprise'] as const

/**
 * How many businesses an owner can have on each plan, or `null` for no limit.
 */
export const PLAN_MAX_BUSINESSES = {
  standard: 1,
  enterprise: null,
} as const satisfies Record<Plan, number | null>
