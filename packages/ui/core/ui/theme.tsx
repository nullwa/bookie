'use client'

import { type FC, type ReactNode } from 'react'
import { type Theme, ThemeContext, useMergedTheme, useTheme } from '../utils/theme'

//#region Component

/**
 * // core/ui/theme.tsx
 *
 * Sets the size and the corners of every component inside, in one place.
 * A component's own `size` or `radius` still wins. Providers nest: one inside another changes only what it sets.
 * It is optional, and adds no element to the page. Without one, components are `normal` and `soft`.
 *
 * @param props The size and the corners, by name, and what they apply to.
 * @returns The children.
 *
 * @example
 * <ThemeProvider size='compact' radius='soft'>
 *   <App />
 * </ThemeProvider>
 */
const ThemeProvider: FC<Props> = ({ size, radius, children }) => <ThemeContext.Provider value={useMergedTheme({ size, radius })}>{children}</ThemeContext.Provider>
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
   * What the theme applies to.
   */
  children: ReactNode
}

//#endregion
