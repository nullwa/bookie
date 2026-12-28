import { STAFF_EMAIL_DOMAIN } from '../constants/user.constant.ts'

/**
 * The sign-in address of someone who works for a business.
 * It isn't a real inbox: it only names the account.
 *
 * @param username Their name in the business.
 * @param slug The business's slug.
 * @returns The address.
 * @example
 * staffEmail('grace', 'salon-yasmine') // 'grace@salon-yasmine.bookie'
 */
export const staffEmail = (username: string, slug: string): string => `${username}@${slug}.${STAFF_EMAIL_DOMAIN}`

/**
 * Whether an address is a staff account's, which has no inbox to write to.
 *
 * @param email The address, lowercased.
 * @returns `true` for an address made by {@link staffEmail}; `false` for a real one.
 */
export const isStaffEmail = (email: string): boolean => email.endsWith(`.${STAFF_EMAIL_DOMAIN}`)
