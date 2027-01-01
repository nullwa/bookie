/**
 * The kinds of business shown in "Your page".
 */
type TradeType = 'salon' | 'restaurant' | 'court' | 'clinic'

/**
 * The colours a booking page can take.
 */
type ColourType = 'purple' | 'earth' | 'green' | 'blue' | 'black'

/**
 * The styles of a business's name.
 */
type NameStyleType = 'elegant' | 'modern'

/**
 * What the example booking page looks like.
 * A colour or name style left out is the one of the trade.
 */
interface LookType {
  /**
   * The kind of business.
   */
  trade: TradeType
  /**
   * The colour picked by the visitor.
   */
  colour?: ColourType
  /**
   * The style of the name picked by the visitor.
   */
  nameStyle?: NameStyleType
}
