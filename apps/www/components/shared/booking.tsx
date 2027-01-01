import type { FC } from 'react'

import { Button } from '@bookie/ui/button'

/**
 * The props of {@link BookingTimes}.
 */
type Props = {
  /**
   * The times.
   */
  times: string[]
  /**
   * The chosen time.
   */
  chosen: string
  /**
   * Whether they're all on one row on a desktop. They're in rows of three otherwise.
   */
  wide?: boolean
  /**
   * Called with the time that is pressed. Left out in a picture.
   */
  onChoose?: (time: string) => void
}

/**
 * The free times of a day, one of them chosen.
 *
 * @param props - The grid's props
 * @returns The grid
 */
export const BookingTimes: FC<Props> = ({ times, chosen, wide = false, onChoose }) => {
  return (
    <div className={`grid grid-cols-3 gap-1.5 ${wide ? 'desk:grid-cols-6' : ''}`}>
      {times.map((time) => (
        <Button key={time} label={time} state={time === chosen ? 'brand' : 'neutral'} variant={time === chosen ? 'solid' : 'outline'} aria-pressed={time === chosen} onClick={() => onChoose?.(time)} />
      ))}
    </div>
  )
}
