import { createContext, use } from 'react'

//#region Types

/**
 * The kinds of business shown in "Your page".
 */
export type Trade = 'salon' | 'restaurant' | 'court' | 'clinic'

/**
 * The colours a booking page can take.
 */
export type Colour = 'purple' | 'earth' | 'green' | 'blue' | 'black'

/**
 * The styles of a business's name.
 */
export type NameStyle = 'elegant' | 'modern'

/**
 * What the example booking page looks like.
 * A colour or name style left out is the one of the trade.
 */
export type Look = {
  /**
   * The kind of business.
   */
  trade: Trade
  /**
   * The colour picked by the visitor.
   */
  colour?: Colour
  /**
   * The style of the name picked by the visitor.
   */
  nameStyle?: NameStyle
}

//#endregion

//#region Store

/**
 * The look before the visitor changes it.
 */
export const START_LOOK: Look = { trade: 'salon' }

/**
 * The current look, and the function that changes it.
 * Outside its provider, it's {@link START_LOOK} and can't be changed.
 */
export const LookContext = createContext<[Look, (look: Look) => void]>([START_LOOK, () => {}])

/**
 * Reads the look of the example booking page.
 *
 * @returns The look, and the function that changes it
 */
export function useLook() {
  return use(LookContext)
}

//#endregion
