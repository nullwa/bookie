import { Badge } from '@bookie/ui/badge'
import type { ComponentProps, ReactNode } from 'react'
import { Icon } from './icon'

/*
 * The parts of the small screens that show the product. They are pictures: nothing here can be used.
 * Each screen is hidden from screen readers, and the words next to it say what it shows.
 */

//#region Surfaces

/**
 * A white card, dark in a dark section.
 *
 * @param props - The props of a `<div>`
 * @param props.rounded - The classes of its corners
 * @returns The card
 */
export function MockCard({ rounded = 'rounded-xl', className = '', ...rest }: ComponentProps<'div'> & { rounded?: string }) {
  return <div className={`overflow-hidden bg-surface shadow-tile dark:shadow-tile-dark ${rounded} ${className}`} {...rest} />
}

/**
 * The first line of a card.
 *
 * @param props - The head's props
 * @param props.children - What stands at each end
 * @returns The line
 */
export function MockHead({ children }: { children: ReactNode }) {
  return <div className='flex items-center justify-between gap-2.5 border-b border-hairline px-3.5 py-2.5'>{children}</div>
}

//#endregion

//#region Parts

/**
 * The first letter of a name, in a circle.
 *
 * @param props - The avatar's props
 * @param props.name - The name
 * @param props.tone - The colour of the circle
 * @param props.size - The classes of its size
 * @returns The avatar
 */
export function MockAvatar({ name, tone = 'blue', size = 'size-6' }: { name: string; tone?: keyof typeof TONES; size?: string }) {
  return (
    <span aria-hidden='true' className={`grid flex-none place-items-center rounded-full font-semibold dark:bg-[#3a3a3d] dark:text-snow ${TONES[tone]} ${size}`}>
      {name[0]}
    </span>
  )
}

/**
 * The mark of the example salon: its first letter in a black square.
 *
 * @param props - The mark's props
 * @param props.name - The name of the salon
 * @param props.className - The classes of its size
 * @returns The mark
 */
export function MockMark({ name, className = 'size-7 rounded-lg' }: { name: string; className?: string }) {
  return (
    <span aria-hidden='true' className={`grid flex-none place-items-center bg-eclipse font-semibold text-white dark:bg-snow dark:text-eclipse ${className}`}>
      {name[0]}
    </span>
  )
}

/**
 * The look of a button.
 *
 * @param props - The props of a `<span>`, and its look
 * @param props.tone - `plain`, `dark` or `brand`
 * @param props.size - Its height and side space: `md`, `sm`, or `icon` for a square
 * @returns The button's picture
 */
export function MockButton({ tone = 'plain', size = 'md', className = '', ...rest }: ComponentProps<'span'> & { tone?: keyof typeof BUTTONS; size?: keyof typeof BUTTON_SIZES }) {
  return <span className={`inline-flex items-center justify-center text-sm font-medium whitespace-nowrap ${BUTTONS[tone]} ${BUTTON_SIZES[size]} ${className}`} {...rest} />
}

/**
 * The status of a booking, with its icon.
 *
 * @param props - The status's props
 * @param props.label - Its text
 * @param props.waiting - Whether the booking waits for an answer. It's confirmed otherwise
 * @returns The badge
 */
export function MockStatus({ label, waiting = false }: { label: string; waiting?: boolean }) {
  return <Badge state={waiting ? 'warning' : 'success'} variant='filled' size='md' radius='sm' label={label} prefix={<Icon name={waiting ? 'waiting' : 'confirmed'} size={14} />} />
}

/**
 * A choice between a few views, the first one chosen.
 *
 * @param props - The control's props
 * @param props.items - The names of the views
 * @param props.className - More classes
 * @returns The control's picture
 */
export function MockSegments({ items, className = '' }: { items: string[]; className?: string }) {
  return (
    <span className={`rounded-lg bg-[#ebebec] p-0.5 text-sm font-medium text-[#5f5f67] ${className}`}>
      {items.map((item, index) => (
        <span key={item} className={`rounded-md px-2.5 py-1 ${index === 0 ? 'bg-white text-eclipse shadow-[0_1px_2px_rgb(24_24_27/0.12)]' : ''}`}>
          {item}
        </span>
      ))}
    </span>
  )
}

/**
 * A switch that is on.
 *
 * @returns The switch's picture
 */
export function MockSwitch() {
  return (
    <span className='flex h-[18px] w-[30px] flex-none justify-end rounded-full bg-brand p-0.5'>
      <i className='size-3.5 rounded-full bg-white shadow-[0_1px_2px_rgb(24_24_27/0.3)]' />
    </span>
  )
}

/**
 * A name and its value, at the two ends of a line.
 *
 * @param props - The line's props
 * @param props.name - The name, in grey
 * @param props.children - The value
 * @returns The line
 */
export function MockPair({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className='flex items-center justify-between gap-2.5 py-[7px]'>
      <span className='text-foreground-muted'>{name}</span>
      <span className='flex items-center gap-1.5 font-medium'>{children}</span>
    </div>
  )
}

//#endregion

//#region Times

/**
 * A row of days, one of them chosen.
 *
 * @param props - The row's props
 * @param props.names - The short names of the days
 * @param props.first - The number of the first day
 * @param props.chosen - The number of the chosen day
 * @param props.className - More classes
 * @returns The row
 */
export function MockDays({ names, first, chosen, className = '' }: { names: string[]; first: number; chosen: number; className?: string }) {
  return (
    <div className={`flex text-sm leading-[1.25] ${className}`}>
      {names.map((name, index) => {
        const on = first + index === chosen
        return (
          <span key={name} className={`grid flex-1 justify-items-center rounded-lg py-1.5 ${on ? 'bg-eclipse text-snow' : ''}`}>
            <span className={on ? 'text-edge' : 'text-foreground-muted'}>{name}</span>
            <strong className='font-semibold'>{first + index}</strong>
          </span>
        )
      })}
    </div>
  )
}

/**
 * The free times of a day, with 14:00 chosen.
 *
 * @param props - The grid's props
 * @param props.times - The times
 * @returns The grid
 */
export function MockTimes({ times }: { times: string[] }) {
  return (
    <div className='grid grid-cols-3 gap-1.5 text-center text-sm font-medium'>
      {times.map((time) => (
        <span key={time} className={`rounded-lg py-[7px] ${time === '14:00' ? 'bg-brand text-snow inset-shadow-[0_1px_0_rgb(255_255_255/0.28)]' : 'inset-ring inset-ring-eclipse/13'}`}>
          {time}
        </span>
      ))}
    </div>
  )
}

//#endregion

//#region Helpers

/**
 * The colours of a {@link MockAvatar}.
 */
const TONES = {
  blue: 'bg-[#dbeeff] text-[#0061b8]',
  purple: 'bg-[#efe7fc] text-[#8140c3]',
  green: 'bg-[#def5e8] text-[#057a39]',
  red: 'bg-[#fbe0e1] text-[#bd041b]',
  grey: 'bg-[#ebebec] text-[#46464c]',
}

/**
 * The colours of a {@link MockButton}.
 */
const BUTTONS = {
  plain: 'bg-white text-eclipse shadow-key dark:bg-[#353538] dark:text-snow dark:shadow-key-dark',
  dark: 'bg-eclipse text-snow shadow-[inset_0_1px_0_rgb(255_255_255/0.2),0_1px_2px_rgb(24_24_27/0.2)]',
  brand: 'bg-brand text-snow shadow-[inset_0_1px_0_rgb(255_255_255/0.28),0_0_0_1px_#0067c2,0_1px_2px_rgb(2_60_120/0.25)]',
}

/**
 * The sizes of a {@link MockButton}.
 */
const BUTTON_SIZES = {
  md: 'h-8 gap-1.5 rounded-lg px-3',
  sm: 'h-[26px] gap-1 rounded-lg px-[9px]',
  icon: 'size-8 rounded-lg',
}

//#endregion
