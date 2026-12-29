/**
 * How many businesses `GET /businesses` gives per page.
 */
export const BUSINESSES_PER_PAGE = 20

/**
 * Slugs no business can have: `/businesses/mine` is another route than `/businesses/:slug`.
 */
export const RESERVED_SLUGS = ['mine'] as const

/**
 * How many photos a business can have, besides its logo.
 */
export const BUSINESS_MAX_PHOTOS = 10

/**
 * How many customers `GET /businesses/mine/:id/customers` gives per page.
 */
export const CUSTOMERS_PER_PAGE = 20

/**
 * How long a business can stay paused, in seconds: 30 days. It is deleted afterwards.
 */
export const BUSINESS_PAUSE_MAX = 30 * 24 * 60 * 60

/**
 * How long before a paused business is deleted its owner is emailed, in seconds: 7 days, then 1 day.
 */
export const BUSINESS_DELETION_NOTICES = [7 * 24 * 60 * 60, 24 * 60 * 60] as const
