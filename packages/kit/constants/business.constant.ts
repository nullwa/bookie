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
