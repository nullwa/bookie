import { Logo } from '@/components/logo'
import { Icon, type IconName } from './icon'

//#region Constants

/**
 * Where bookings come from, and where they show up. Each side has three places.
 */
const SIDES: { place: string; nodes: [icon: IconName, name: string][] }[] = [
  {
    place: 'left-[2%] sm:left-[8%]',
    nodes: [
      ['calendar', 'Booking page'],
      ['phone', 'Phone calls'],
      ['person', 'Walk-ins'],
    ],
  },
  {
    place: 'right-[2%] sm:right-[8%]',
    nodes: [
      ['clock', 'Team calendar'],
      ['mail', 'Emails'],
      ['places', 'Rooms, tables'],
    ],
  },
]

//#endregion

//#region Component

/**
 * A drawing of everything that meets in the product: a beam of light runs from each of three sources to the middle,
 * and from there to the three places where a booking shows up.
 *
 * @returns The drawing, with the names of its places as text
 */
export function Hub() {
  return (
    <div className="relative h-84 overflow-hidden md:h-92">
      <svg viewBox="0 0 1000 300" preserveAspectRatio="none" fill="none" aria-hidden="true" className="absolute inset-0 size-full">
        <defs>
          <linearGradient id="hub" gradientUnits="userSpaceOnUse" x1="100" x2="900" y1="0" y2="0">
            <stop stopColor="#5b5cf0" />
            <stop offset="0.5" stopColor="#0272d5" />
            <stop offset="1" stopColor="#14b2e8" />
          </linearGradient>
        </defs>
        {[0, 1, 2].flatMap((row) =>
          [false, true].map((out) => (
            <g key={`${row} ${out}`}>
              <path d={curve(row, out)} vectorEffect="non-scaling-stroke" strokeWidth="2" className="stroke-brand/15" />
              <path d={curve(row, out)} stroke="url(#hub)" vectorEffect="non-scaling-stroke" strokeWidth="3" strokeLinecap="round" style={{ animationDelay: `${row * 1.1 + (out ? 1.5 : 0)}s` }} className="signal" />
            </g>
          )),
        )}
      </svg>
      {SIDES.map(({ place, nodes }) => (
        <ul key={place} className={`absolute inset-y-0 grid w-26 grid-rows-3 ${place}`}>
          {nodes.map(([icon, name]) => (
            <li key={name} className="relative grid place-items-center text-center text-[13px] font-medium">
              <span className="grid size-11 place-items-center rounded-xl border border-separator bg-white shadow-[0_12px_24px_-12px_rgb(0_30_80/0.3)]">
                <span className="size-5">
                  <Icon name={icon} />
                </span>
              </span>
              <span className="absolute top-[calc(50%+1.75rem)] rounded-md bg-white px-1 whitespace-nowrap">{name}</span>
            </li>
          ))}
        </ul>
      ))}
      <span className="absolute top-1/2 left-1/2 grid size-18 -translate-1/2 place-items-center rounded-2xl bg-brand text-white shadow-[0_24px_48px_-12px_rgb(2_114_213/0.6)] sm:size-24 md:size-26">
        <Logo className="h-4.5 w-auto sm:h-6 md:h-6.5" />
      </span>
    </div>
  )
}

//#endregion

//#region Helpers

/**
 * Draws the line between a place and the middle.
 *
 * @param row - The row of the place, from `0`
 * @param out - `true` from the middle to the right, `false` from the left to the middle
 * @returns The path, for an `svg` of 1000 by 300
 */
function curve(row: number, out: boolean): string {
  const side = 50 + row * 100
  const middle = 150 + (row - 1) * 26
  return out ? `M500 ${middle}C700 ${middle} 640 ${side} 870 ${side}` : `M130 ${side}C360 ${side} 300 ${middle} 500 ${middle}`
}

//#endregion
