//#region Types

/**
 * What the brand looks like in one environment.
 */
interface Brand {
  /**
   * The address of the logo, shown as the icon of the tab.
   */
  icon: string
}

//#endregion

//#region Brand

/**
 * The brand in each environment, so that nobody takes a test website for the real one.
 * The logo is yellow in development, green in staging and blue in production.
 */
const BRANDS: Record<string, Brand> = {
  development: { icon: '/logo/logo-dev.svg' },
  staging: { icon: '/logo/logo-stage.svg' },
  production: { icon: '/logo/logo.svg' },
}

/**
 * The brand in the environment named by `APP_ENV`, which is read when the website is built.
 * It's the one of production when `APP_ENV` is missing or unknown, so visitors never see a test logo.
 */
export const BRAND: Brand = BRANDS[process.env.APP_ENV ?? ''] ?? BRANDS.production

//#endregion
