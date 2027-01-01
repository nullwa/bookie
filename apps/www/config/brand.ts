//#region Types

/**
 * What the brand looks like in one environment.
 */
interface Brand {
  /**
   * The address of the logo, shown as the icon of the tab.
   */
  icon: string
  /**
   * The colour of the wordmark. Left out, it takes the one of the text around it.
   */
  colour?: string
}

//#endregion

//#region Brand

/**
 * The brand in each environment, so that nobody takes a test website for the real one.
 * Each colour is the one of its logo. Production has none: its blue can't be read on the sky of the header.
 */
const BRANDS: Record<string, Brand> = {
  development: { icon: '/logo/logo-dev.svg', colour: '#f2d466' },
  staging: { icon: '/logo/logo-stage.svg', colour: '#a4e360' },
  production: { icon: '/logo/logo.svg' },
}

/**
 * The brand in the environment named by `APP_ENV`, which is read when the website is built.
 * It's the one of production when `APP_ENV` is missing or unknown, so visitors never see a test logo.
 */
export const BRAND: Brand = BRANDS[process.env.APP_ENV ?? ''] ?? BRANDS.production

//#endregion
