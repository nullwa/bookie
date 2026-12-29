/**
 * How many businesses `GET /businesses` gives per page.
 */
export const BUSINESSES_PER_PAGE = 20

/**
 * Slugs no business can have: `/businesses/mine` is another route than `/businesses/:slug`.
 */
export const RESERVED_SLUGS = ['mine'] as const
