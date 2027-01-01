import type { ComponentProps } from 'react'
import { useLook } from '@/providers/look-provider'
import type { Look } from '@/providers/store/look-store'

/**
 * A link to "Your page" that shows it for one trade, in that trade's own colour and name style.
 *
 * @param props - The link's props, and the trade
 * @param props.trade - The kind of business to show
 * @returns The link
 */
export function TradeLink({ trade, children, ...rest }: ComponentProps<'a'> & Pick<Look, 'trade'>) {
  const { setLook } = useLook()
  return (
    <a href='#page' onClick={() => setLook({ trade })} {...rest}>
      {children}
    </a>
  )
}
