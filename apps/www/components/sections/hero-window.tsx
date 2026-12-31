import type { CSSProperties } from 'react'
import type { Dictionary } from '@/i18n'
import { useT } from '@/providers/store/i18n'
import { Icon } from '../icon'
import { MockAvatar, MockButton, MockMark, MockPair, MockSegments, MockStatus } from '../mock'

//#region Window

/**
 * A picture of the calendar of an example salon: its menu, the day of four people, and a request.
 * On phones only the calendar stays, with two people.
 *
 * @param props - The window's props
 * @param props.style - How the window arrives
 * @returns The window
 */
export function HeroWindow({ style }: { style: CSSProperties }) {
  return (
    <div aria-hidden='true' style={style} className='enter rounded-[15px] bg-white/38 p-1.75 shadow-[0_40px_90px_rgb(7_28_52/0.32),0_0_0_1px_rgb(255_255_255/0.3)]'>
      <div className='flex overflow-hidden rounded-lg bg-white text-sm leading-[1.4] tabular-nums'>
        <Sidebar />
        <Day />
        <Request />
      </div>
    </div>
  )
}

//#endregion

//#region Sidebar

/**
 * The menu of the product, over a small calendar of the month.
 *
 * @returns The side of the window
 */
function Sidebar() {
  const t = useT()
  const { menu } = t.hero
  return (
    <div className='hidden w-52 flex-none flex-col gap-0.5 border-e border-separator bg-[#f5f5f5] px-2.5 py-3 desk:flex'>
      <div className='flex items-center gap-2.25 px-1.5 pt-1 pb-2.5'>
        <MockMark name={t.salon} className='size-7 rounded-lg text-base' />
        <strong className='flex-1 text-base font-semibold'>{t.salon}</strong>
        <Icon name='updown' size={14} stroke={1.7} className='text-foreground-muted' />
      </div>
      <div className='mb-2 flex h-8 items-center gap-2 rounded-lg bg-white px-2.5 text-foreground-muted ring ring-separator'>
        <Icon name='search' size={14} stroke={1.7} />
        {t.hero.search}
      </div>
      <div className='flex h-8 items-center gap-2.25 rounded-lg bg-white px-2.5 text-base font-medium shadow-[0_0_0_1px_rgb(24_24_27/0.05),0_1px_2px_rgb(24_24_27/0.08)]'>
        <Icon name='calendar' stroke={1.7} className='text-brand' />
        {menu.calendar}
      </div>
      {(
        [
          ['inbox', menu.requests],
          ['person', menu.customers],
          ['label', menu.services],
          ['people', menu.team],
          ['clock', menu.hours],
        ] as const
      ).map(([icon, label]) => (
        <div key={icon} className='flex h-8 items-center gap-2.25 px-2.5 text-base text-foreground-muted'>
          <Icon name={icon} stroke={1.7} />
          {label}
          {icon === 'inbox' && <b className='ms-auto rounded-full bg-[#dbeeff] px-1.75 text-sm font-semibold text-[#0061b8]'>3</b>}
        </div>
      ))}
      <div className='mt-3.5 border-t border-separator px-1.5 pt-3'>
        <strong className='font-semibold'>{t.hero.month}</strong>
        <div className='mt-2 grid grid-cols-7 text-center leading-6'>
          {t.hero.weekdays.map((day, index) => (
            // Two days can share a letter, and their order never changes.
            // oxlint-disable-next-line react/no-array-index-key
            <span key={index} className='text-foreground-muted'>
              {day}
            </span>
          ))}
          {Array.from({ length: 31 }, (_, index) => (
            <span key={index + 1} className={index === 17 ? 'rounded-full bg-brand font-semibold text-white' : ''}>
              {index + 1}
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}

//#endregion

//#region Day

/**
 * The height of an hour of the calendar, in pixels.
 */
const HOUR = 56

/**
 * The calendar of Thursday, one column per person, with a red line at the present time.
 *
 * @returns The middle of the window
 */
function Day() {
  const t = useT()
  return (
    <div className='min-w-0 flex-1'>
      <div className='flex h-14 items-center gap-2.5 border-b border-separator px-4'>
        <MockButton className='max-desk:hidden'>{t.hero.today}</MockButton>
        <span className='flex gap-1.5 text-foreground-muted max-desk:hidden'>
          <Icon name='previous' stroke={1.7} className='rtl:-scale-x-100' />
          <Icon name='next' stroke={1.7} className='rtl:-scale-x-100' />
        </span>
        <strong className='flex-1 text-lg font-semibold whitespace-nowrap'>{t.thursday}</strong>
        <MockSegments items={[t.words.day, t.words.week, t.words.month]} className='hidden desk:inline-flex' />
        <MockButton tone='brand'>
          <Icon name='plus' size={14} stroke={2.2} />
          {t.hero.book}
        </MockButton>
      </div>
      <div className='relative grid grid-cols-[46px_1fr_1fr] desk:grid-cols-[52px_1fr_1fr_1fr_1fr]'>
        <div className='pt-12 text-center text-foreground-muted'>
          {Array.from({ length: 8 }, (_, index) => (
            <div key={index} style={{ height: HOUR }}>
              {index + 9}:00
            </div>
          ))}
        </div>
        {team(t).map((member, index) => (
          <div key={member.name} className={`min-w-0 border-s border-hairline ${index > 1 ? 'max-desk:hidden' : ''}`}>
            <div className='flex h-14 items-center gap-2 overflow-hidden border-b border-separator px-2.5 whitespace-nowrap'>
              <MockAvatar name={member.name} tone={member.tone} size='size-7' />
              <span className='leading-[1.3]'>
                <strong className='block font-semibold'>{member.name}</strong>
                <span className='text-foreground-muted'>{member.role}</span>
              </span>
            </div>
            <div className='relative bg-[repeating-linear-gradient(#fff_0_55px,#efeff0_55px_56px)]' style={{ height: HOUR * 8 }}>
              <div className='absolute inset-x-0 hatch px-2.5 py-1.5 text-foreground-muted' style={{ top: member.pause[0] * HOUR, height: member.pause[1] * HOUR - 1 }}>
                <span className='rounded-sm bg-snow px-[5px]'>{t.words.break}</span>
              </div>
              {member.bookings.map((booking) => (
                <Event key={booking.start} {...booking} tone={member.tone} />
              ))}
            </div>
          </div>
        ))}
        <div className='absolute inset-x-0 top-[178px] flex items-center'>
          <span className='ms-1.5 rounded-md bg-[#e50d25] px-1.5 py-px font-semibold text-white'>11:21</span>
          <span className='h-[1.5px] flex-1 bg-[#e50d25]' />
        </div>
      </div>
    </div>
  )
}

/**
 * A booking of the calendar.
 */
type Booking = {
  /**
   * When it starts, in hours after 9:00.
   */
  start: number
  /**
   * How long it takes, in hours.
   */
  length: number
  /**
   * The name of the customer.
   */
  customer: string
  /**
   * The name of the service.
   */
  service: string
  /**
   * Whether it waits for an answer. It's confirmed when left out.
   */
  waiting?: boolean
}

/**
 * A booking, at its place in the column of a person. It's pale once it's over.
 *
 * @param props - The booking, and the colour of the person
 * @returns The block
 */
function Event({ start, length, customer, service, waiting, tone }: Booking & { tone: keyof typeof EVENTS }) {
  const colours = waiting ? 'bg-[#fff4df] text-[#946004] inset-ring-[1.5px] inset-ring-[#f5a524] *:first:bg-[#f5a524]' : EVENTS[tone]
  const minutes = String((start % 1) * 60).padStart(2, '0')
  return (
    <div className={`absolute inset-x-[3px] flex gap-[7px] overflow-hidden rounded-md pe-2 leading-[1.35] ${colours} ${start + length <= 2.35 ? 'opacity-55' : ''}`} style={{ top: start * HOUR + 1, height: length * HOUR - 3 }}>
      <span className='w-[3px] flex-none' />
      <span className='min-w-0 flex-1 pt-[3px]'>
        <span className='flex justify-between gap-1.5'>
          <strong className='font-semibold text-eclipse'>{customer}</strong>
          {Math.floor(9 + start)}:{minutes}
        </span>
        {service}
      </span>
    </div>
  )
}

/**
 * The colours of the bookings of each person: the ground, the text, and the bar at the start.
 */
const EVENTS = {
  blue: 'bg-[#dbeeff] text-[#0061b8] *:first:bg-brand',
  grey: 'bg-[#ebebec] text-[#46464c] *:first:bg-[#6a6a73]',
  green: 'bg-[#def5e8] text-[#057a39] *:first:bg-[#17c964]',
  purple: 'bg-[#efe7fc] text-[#8140c3] *:first:bg-[#9152d5]',
}

/**
 * Lists the people of the salon, with their bookings of the day.
 *
 * @param t - The texts
 * @returns Four people. A pause is its start and its length, in hours after 9:00
 */
function team({ people, services, haircut, blowDry, colour, hero: { roles } }: Dictionary) {
  const members: { name: string; role: string; tone: keyof typeof EVENTS; pause: [number, number]; bookings: Booking[] }[] = [
    {
      name: people.dora,
      role: roles.hair,
      tone: 'blue',
      pause: [3, 1],
      bookings: [
        { start: 0, length: 2, customer: people.leila, service: colour.name },
        { start: 2.25, length: 0.75, customer: people.maya, service: haircut.name },
        { start: 4.25, length: 0.75, customer: people.salma, service: blowDry.name },
        { start: 5, length: 0.75, customer: people.hana, service: haircut.name, waiting: true },
        { start: 6, length: 2, customer: people.rim, service: colour.name },
      ],
    },
    {
      name: people.sami,
      role: roles.barber,
      tone: 'grey',
      pause: [2.5, 0.75],
      bookings: [
        { start: 0, length: 0.75, customer: people.karim, service: haircut.name },
        { start: 1, length: 1.25, customer: people.youssef, service: services.cutAndBeard },
        { start: 3.5, length: 0.75, customer: people.selim, service: haircut.name },
        { start: 4.5, length: 1.25, customer: people.adem, service: services.cutAndBeard },
        { start: 6, length: 0.75, customer: people.walid, service: haircut.name },
      ],
    },
    {
      name: people.amel,
      role: roles.massage,
      tone: 'green',
      pause: [3, 1],
      bookings: [
        { start: 0, length: 1.5, customer: people.wafa, service: services.massage },
        { start: 1.75, length: 1.25, customer: people.nour, service: services.massage },
        { start: 4, length: 2, customer: people.sonia, service: services.hotStones },
        { start: 6.5, length: 1.5, customer: people.aya, service: services.massage },
      ],
    },
    {
      name: people.ines,
      role: roles.nails,
      tone: 'purple',
      pause: [4, 1],
      bookings: [
        { start: 0, length: 1, customer: people.meriem, service: services.manicure },
        { start: 1.25, length: 1.75, customer: people.lina, service: services.gelNails },
        { start: 3, length: 1, customer: people.farah, service: services.manicure },
        { start: 5, length: 1.5, customer: people.yasmine, service: services.gelNails },
        { start: 7, length: 1, customer: people.olfa, service: services.manicure },
      ],
    },
  ]
  return members
}

//#endregion

//#region Request

/**
 * A request that waits for an answer, with the customer's message and past visits.
 *
 * @returns The other side of the window
 */
function Request() {
  const t = useT()
  const { hero, words } = t
  return (
    <div className='hidden w-63 flex-none border-s border-separator px-4 pb-4 desk:block'>
      <div className='flex h-14 items-center justify-between'>
        <strong className='text-base font-semibold'>{hero.request}</strong>
        <MockStatus label={words.waiting} waiting />
      </div>
      <div className='flex items-center gap-2.5 pt-1 pb-3.5'>
        <MockAvatar name={t.people.hana} size='size-10 text-base' />
        <span className='flex-1'>
          <strong className='block text-base font-semibold'>{t.people.hana}</strong>
          <span className='text-foreground-muted'>{hero.visit}</span>
        </span>
        <MockButton size='icon'>
          <Icon name='phone' size={14} stroke={1.7} />
        </MockButton>
      </div>
      <div className='rounded-lg px-3 pt-2.5 pb-[5px] inset-ring inset-ring-separator'>
        <div className='flex gap-2.5 border-b border-hairline pb-2'>
          <span className='w-[3px] flex-none rounded-xs bg-[#f5a524]' />
          <span>
            <strong className='block text-base font-semibold'>{t.haircut.name}</strong>
            <span className='text-foreground-muted'>{hero.when}</span>
          </span>
        </div>
        <MockPair name={words.with}>
          <MockAvatar name={t.people.dora} size='size-5' />
          {t.people.dora}
        </MockPair>
        <MockPair name={words.price}>{t.haircut.price}</MockPair>
      </div>
      <div className='mt-2.5 rounded-lg bg-[#f5f5f5] px-3 py-[9px]'>
        <span className='block text-foreground-muted'>{hero.messageLabel}</span>
        {hero.message}
      </div>
      <div className='my-3.5 grid grid-cols-2 gap-2'>
        <MockButton>{words.decline}</MockButton>
        <MockButton tone='dark'>{words.approve}</MockButton>
      </div>
      <div className='border-t border-hairline pt-2.5'>
        <strong className='mb-[3px] block font-semibold'>{hero.before}</strong>
        {[t.haircut, t.blowDry].map(({ name, price }, index) => (
          <div key={name} className='flex gap-2 py-[3px] text-foreground-muted'>
            <span className='flex-1'>{hero.history[index]}</span>
            <span className='text-eclipse'>{name}</span>
            {price}
          </div>
        ))}
      </div>
    </div>
  )
}

//#endregion
