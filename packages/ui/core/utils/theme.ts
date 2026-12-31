import { createContext, useContext, useMemo } from 'react'

//#region Types

/**
 * How much room components take, by name.
 * They stand for the components' own `sm`, `md` and `lg`.
 */
export type ThemeSize = 'compact' | 'normal' | 'wide'

/**
 * How round corners are, by name.
 * They stand for the components' own `none`, `sm`, `md`, `lg` and `rounded`.
 */
export type ThemeRadius = 'sharp' | 'soft' | 'smooth' | 'round' | 'pill'

/**
 * What a theme sets.
 */
export type Theme = {
  /**
   * The size of every component that isn't given its own.
   */
  size: ThemeSize
  /**
   * The corners of every component that isn't given its own.
   */
  radius: ThemeRadius
}

/**
 * A component's own `size`.
 */
type Size = 'sm' | 'md' | 'lg'

/**
 * A component's own `radius`.
 */
type Radius = 'none' | 'sm' | 'md' | 'lg' | 'rounded'

//#endregion

//#region Constants

/**
 * The `size` each name stands for.
 */
const SIZES: Record<ThemeSize, Size> = { compact: 'sm', normal: 'md', wide: 'lg' }

/**
 * The `radius` each name stands for.
 */
const RADII: Record<ThemeRadius, Radius> = { sharp: 'none', soft: 'sm', smooth: 'md', round: 'lg', pill: 'rounded' }

//#endregion

//#region Context

/**
 * Carries the theme to the components.
 * A provider is optional: without one, components read the defaults set here.
 */
export const ThemeContext = createContext<Theme>({ size: 'normal', radius: 'soft' })

/**
 * Reads the theme around a component, to make one of your own follow it.
 *
 * @returns The names set by the nearest `ThemeProvider`, or the defaults, `normal` and `soft`, when there is none.
 *
 * @example
 * const { size } = useTheme()
 * return <ul className={size === 'compact' ? 'gap-1' : 'gap-3'}>…</ul>
 */
export const useTheme = () => useContext(ThemeContext)

/**
 * Makes the theme of a provider: what it sets, over the theme around it.
 *
 * @param own What the provider sets.
 * @returns The whole theme, the same object until a name in it changes.
 */
export function useMergedTheme(own: Partial<Theme>): Theme {
  const outer = useTheme()
  const size = own.size ?? outer.size
  const radius = own.radius ?? outer.radius
  return useMemo(() => ({ size, radius }), [size, radius])
}

//#endregion

//#region Component props

/**
 * Finds a component's size.
 *
 * @param own Its `size` prop, or its group's; it wins over the theme.
 * @returns The size to draw.
 */
export function useSize(own: Size | null | undefined): Size {
  const { size } = useTheme()
  return own ?? SIZES[size]
}

/**
 * Finds a component's corners.
 *
 * @param own Its `radius` prop; it wins over the theme.
 * @returns The radius to draw.
 */
export function useRadius(own: Radius | null | undefined): Radius
/**
 * Finds the corners of a component that has no `rounded`.
 *
 * @param own Its `radius` prop; it wins over the theme.
 * @param most The roundest it can be, which it takes in a `pill` theme.
 * @returns The radius to draw.
 */
export function useRadius(own: Exclude<Radius, 'rounded'> | null | undefined, most: 'lg'): Exclude<Radius, 'rounded'>
export function useRadius(own: Radius | null | undefined, most?: 'lg'): Radius {
  const { radius } = useTheme()
  if (own) return own
  const themed = RADII[radius]
  return themed === 'rounded' && most ? most : themed
}

//#endregion
