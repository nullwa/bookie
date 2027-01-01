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
 * The look of the example booking page, and how to change it.
 */
export interface LookStore {
  /**
   * The current look.
   */
  look: Look
  /**
   * Changes the look.
   */
  setLook: (look: Look) => void
}

/**
 * The look before the visitor changes it. Outside the provider, it can't be changed.
 */
export const lookStore: LookStore = {
  look: { trade: 'salon' },
  setLook: () => {},
}

//#endregion
