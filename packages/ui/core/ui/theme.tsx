'use client'

import { type FC, type ReactNode } from 'react'
import { type Theme, ThemeContext, useMergedTheme, useTheme } from '../utils/theme'

//#region Component

/**
 * // core/ui/theme.tsx
 *
 * Sets the size, the corners and the locale of every component inside, in one place.
 * A component's own prop still wins. Providers nest: one inside another changes only what it sets.
 * It is optional, and adds no element to the page. Without one, components are `normal`, `soft` and in `en-US`.
 *
 * @param props The size and the corners, by name, the locale, and what they apply to.
 * @returns The children.
 *
 * @example
 * <ThemeProvider size='compact' radius='soft'>
 *   <App />
 * </ThemeProvider>
 */
const ThemeProvider: FC<Props> = ({ size, radius, locale, children }) => <ThemeContext.Provider value={useMergedTheme({ size, radius, locale })}>{children}</ThemeContext.Provider>
ThemeProvider.displayName = 'ThemeProvider'

export { ThemeProvider, useTheme }
export type { Theme, ThemeRadius, ThemeSize } from '../utils/theme'

//#endregion

//#region Types

/**
 * The provider's props.
 */
type Props = {
  /**
   * How much room components take: `compact`, `normal` or `wide`, for `sm`, `md` and `lg`.
   * Left out, it is the one around it.
   */
  size?: Theme['size']
  /**
   * How round corners are: `sharp`, `soft`, `smooth`, `round` or `pill`, for `none`, `sm`, `md`, `lg` and `rounded`.
   * Left out, it is the one around it.
   */
  radius?: Theme['radius']
  /**
   * The BCP 47 locale numbers and dates are written in, such as `ar` or `fr-FR`.
   * It doesn't translate words or turn the page: set `dir='rtl'` on `<html>` for that. Left out, it is the one around it.
   */
  locale?: Theme['locale']
  /**
   * What the theme applies to.
   */
  children: ReactNode
}

//#endregion
