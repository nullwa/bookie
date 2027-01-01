import type { AnchorHTMLAttributes, FC } from 'react'

import { useLook } from '@/providers/look-provider'

/**
 * The props of {@link TradeLink}.
 */
type Props = AnchorHTMLAttributes<HTMLAnchorElement> & {
  /**
   * The kind of business to show.
   */
  trade: TradeType
}

/**
 * A link to "Your page" that shows it for one trade, in that trade's own colour and name style.
 *
 * @param props - The link's props, and the trade
 * @returns The link
 */
export const TradeLink: FC<Props> = ({ trade, children, ...rest }) => {
  const { setLook } = useLook()
  return (
    <a href='#page' onClick={() => setLook({ trade })} {...rest}>
      {children}
    </a>
  )
}
