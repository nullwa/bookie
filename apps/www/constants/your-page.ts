import type { ThemeRadius } from '@bookie/ui/theme'

/**
 * What each kind of business starts with: its colour, the style of its name, its photo and its free times.
 */
export const TRADES: Record<TradeType, { colour: ColourType; nameStyle: NameStyleType; weight: string; photo: string; times: string[] }> = {
  salon: { colour: 'purple', nameStyle: 'elegant', weight: 'font-normal', photo: 'hair', times: ['9:00', '9:45', '11:00', '13:30', '14:15', '16:00'] },
  restaurant: { colour: 'earth', nameStyle: 'elegant', weight: 'font-normal', photo: 'restaurant', times: ['12:00', '12:30', '13:30', '19:30', '20:00', '21:30'] },
  court: { colour: 'green', nameStyle: 'modern', weight: 'font-bold', photo: 'padel', times: ['8:00', '9:30', '17:00', '18:30', '20:00', '21:30'] },
  clinic: { colour: 'blue', nameStyle: 'modern', weight: 'font-medium', photo: 'clinic', times: ['8:30', '9:15', '10:00', '11:30', '14:00', '15:15'] },
}

/**
 * The value of each colour. White text is readable on all of them.
 */
export const COLOURS: Record<ColourType, string> = {
  purple: '#8140c3',
  earth: '#8a3b12',
  green: '#057a39',
  blue: '#0061b8',
  black: '#18181b',
}

/**
 * The font of each style of name.
 */
export const FONTS: Record<NameStyleType, string> = {
  elegant: 'font-name font-normal',
  modern: 'font-sans font-semibold',
}

/**
 * The corners of the components of the page, for each choice.
 */
export const CORNERS: Record<'square' | 'soft' | 'round', ThemeRadius> = { square: 'sharp', soft: 'soft', round: 'pill' }

/**
 * The drawing of each layout, in a box of 40 by 30: the cover, then what follows it.
 */
export const LAYOUTS = {
  classic: ['M0 0h40v10H0z', 'M0 13h18v17H0zM21 13h19v17H21z'],
  side: ['M0 0h14v30H0z', 'M17 0h23v13H17zM17 16h23v14H17z'],
  reversed: ['M0 0h40v10H0z', 'M0 13h12v17H0zM15 13h25v4H15zM15 19.5h25v4H15zM15 26h25v4H15z'],
  stacked: ['M0 0h40v10H0z', 'M0 13h40v7H0zM0 23h40v7H0z'],
}

/**
 * The panels of choices, in order. On phones they're tabs, and only one is open.
 */
export const PANELS = ['layout', 'customise', 'details'] as const

/**
 * The page before the visitor changes it.
 */
export const START = {
  layout: 'classic' as keyof typeof LAYOUTS,
  corners: 'soft' as keyof typeof CORNERS,
  list: 'list' as 'list' | 'cards',
  cover: 'photo' as 'colour' | 'photo',
  position: 'start' as 'start' | 'centre',
  shown: { logo: true, line: true, durations: true, prices: true },
}
