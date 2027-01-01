'use client'

import type { FC, ReactNode } from 'react'
import { useRef, useState } from 'react'

import { Check, Clock, Pointer } from 'lucide-react'

import { Avatar } from '@bookie/ui/avatar'
import { Button } from '@bookie/ui/button'
import { Tab, Tabs } from '@bookie/ui/tabs'

import { BookingTimes } from '@/components/shared/booking'
import { Section } from '@/components/shared/section'

import { useI18N } from '@/providers/i18n-provider'

//#region Data

/**
 * The times the phone offers.
 */
const TIMES = ['9:00', '10:30', '11:15', '13:30', '15:00', '16:30']

/**
 * The rows of the desk's calendar. Noon is the break.
 */
const DAY = ['9:00', '9:45', '10:30', '11:15', '12:00', '13:30', '14:15', '15:00', '16:30']

//#endregion

//#region Section

/**
 * "Try it": a phone and a desk that share one booking. It's chosen and asked for on the phone, then accepted at the desk.
 * Nothing leaves the page.
 *
 * @returns The section
 */
export const Try: FC = () => {
  const { try: text, words, salon, comma, people, days, haircut, blowDry, colour } = useI18N().t
  const { dora, hana } = people
  const services = [haircut, blowDry, colour]
  // The bookings already in the calendar, by time.
  const taken: Record<string, string> = {
    '9:45': people.leila + comma + haircut.name.toLowerCase(),
    '14:15': people.salma + comma + blowDry.name.toLowerCase(),
  }

  const [chosen, setChosen] = useState(0)
  const [time, setTime] = useState('13:30')
  const [stage, setStage] = useState<Stage>('choosing')
  const screen = useRef<HTMLDivElement>(null)
  const banner = useRef<HTMLDivElement>(null)

  const service = services[chosen]
  const visit = hana + comma + service.name.toLowerCase()
  const news = {
    choosing: text.empty,
    waiting: { title: visit + comma + time, text: text.held },
    accepted: text.done,
  }[stage]

  // The button that was pressed leaves the page: the keyboard carries on from the screen it was in.
  const go = (next: Stage, place: typeof screen) => {
    setStage(next)
    place.current?.focus({ preventScroll: true })
  }

  return (
    <Section id='try' icon={Pointer} badge={text.badge} title={text.title} className='tabular-nums'>
      <div className='pixels grid items-center justify-items-center overflow-hidden rounded-xl bg-[#0070ff] bg-[url(/images/sky-demo.png)] bg-cover bg-center px-4 pt-5 pb-4 desk:grid-cols-2 desk:p-6'>
        <div className='phone'>
          <i className='top-35.5 left-[-2.5px] h-6.5' />
          <i className='top-48 left-[-2.5px] h-13' />
          <i className='top-64 left-[-2.5px] h-13' />
          <i className='top-56.5 right-[-2.5px] h-21' />
          <div className='phone-bezel'>
            <div ref={screen} tabIndex={-1} className='relative flex h-full flex-col gap-4 overflow-hidden rounded-t-[46px] bg-white px-4.5 pb-7 outline-none *:flex-none desk:gap-5 desk:pb-5'>
              {/* The hour, the signal and the battery. */}
              <div aria-hidden='true' className='absolute inset-x-0 top-2.5 z-1 flex h-6.75 items-center justify-between ps-8 pe-6 leading-none font-semibold'>
                <span>9:41</span>
                <svg width='64' height='12' viewBox='0 0 64 12' className='fill-eclipse'>
                  <rect x='0' y='7.5' width='3' height='4' rx='1' />
                  <rect x='4.5' y='5.5' width='3' height='6' rx='1' />
                  <rect x='9' y='3' width='3' height='8.5' rx='1' />
                  <rect x='13.5' y='0.5' width='3' height='11' rx='1' />
                  <path d='M21.5 4.3a8.5 8.5 0 0 1 12 0M24 7a5 5 0 0 1 7 0' fill='none' stroke='#18181b' strokeWidth='1.9' strokeLinecap='round' />
                  <circle cx='27.5' cy='10' r='1.5' />
                  <rect x='38.5' y='0.5' width='22' height='11' rx='3.5' fill='none' stroke='#18181b' opacity='.4' />
                  <rect x='40' y='2' width='19' height='8' rx='2.2' />
                  <path d='M62 4v4c.9-.3 1.5-1.1 1.5-2S62.9 4.3 62 4z' opacity='.45' />
                </svg>
              </div>
              <div aria-hidden='true' className='-mx-4.5 h-35.5 bg-[linear-gradient(rgb(255_255_255/0.55),rgb(255_255_255/0)_46%),url(/images/photo-hair.jpg)] bg-cover bg-position-[50%_34%]' />
              <div className='flex items-center gap-3'>
                <Avatar alt='' fallback={salon[0]} />
                <span className='leading-[1.3]'>
                  <strong className='block text-lg leading-[1.3] font-semibold'>{salon}</strong>
                  <span className='text-sm text-[#057a39]'>{text.open}</span>
                </span>
              </div>
              {stage === 'choosing' ?
                <>
                  <div className='overflow-hidden rounded-xl inset-ring inset-ring-separator'>
                    {services.map(({ name, duration, price }, index) => (
                      <button
                        key={name}
                        type='button'
                        aria-pressed={index === chosen}
                        onClick={() => setChosen(index)}
                        className='group flex min-h-12.25 w-full cursor-pointer items-center gap-2.5 border-b border-hairline px-3 py-1.5 text-start transition-colors -outline-offset-3 active:bg-[#f5f5f5] aria-pressed:bg-[#f5f5f5]'>
                        <span aria-hidden='true' className='size-4.5 flex-none rounded-full border-[1.5px] border-edge bg-white group-aria-pressed:border-[5.5px] group-aria-pressed:border-brand' />
                        <span className='flex-1 leading-[1.3]'>
                          <strong className='block font-medium'>{name}</strong>
                          <span className='text-sm text-foreground-muted'>{duration}</span>
                        </span>
                        <span className='font-semibold'>{price}</span>
                      </button>
                    ))}
                  </div>
                  <div aria-hidden='true'>
                    <div className='flex text-sm leading-tight gap-1'>
                      {[days.thu, days.fri, days.sat, days.sun, days.mon].map((name, index) => (
                        <span key={name} className={`grid flex-1 justify-items-center rounded-sm py-1.5 ${index === 0 ? 'bg-eclipse text-snow' : ''}`}>
                          <span className={index === 0 ? 'text-edge' : 'text-foreground-muted'}>{name}</span>
                          <strong className='font-semibold'>{18 + index}</strong>
                        </span>
                      ))}
                    </div>
                  </div>
                  <BookingTimes times={TIMES} chosen={time} onChoose={setTime} />
                  <div className='-mx-4.5 mt-auto flex items-center gap-3 border-t border-hairline px-4.5 pt-3'>
                    <span className='flex-1 leading-[1.3]'>
                      <strong className='block text-lg leading-[1.3] font-semibold'>{service.price}</strong>
                      <span className='text-sm text-foreground-muted'>{service.name}</span>
                    </span>
                    <Button state='brand' label={text.ask.replace('{time}', time)} onClick={() => go('waiting', screen)} />
                  </div>
                </>
              : <>
                  <div className='my-auto grid animate-arrive justify-items-center gap-3 text-center'>
                    <span className={`grid size-15 place-items-center rounded-full transition-colors duration-240 ${stage === 'accepted' ? 'bg-[#def5e8] text-[#057a39]' : 'bg-[#fff4df] text-[#946004]'}`}>
                      {stage === 'accepted' ?
                        <Check size={30} strokeWidth={2.2} />
                      : <Clock size={30} strokeWidth={2.2} />}
                    </span>
                    <strong className='text-2xl leading-normal font-semibold'>{stage === 'accepted' ? words.booked : text.sent}</strong>
                    <div className='mt-1.5 w-full rounded-xl px-3.5 py-1.5 leading-[1.4] inset-ring inset-ring-separator'>
                      <Detail name={words.service}>{service.name}</Detail>
                      <Detail name={words.time}>{time}</Detail>
                      <Detail name={words.with}>{dora}</Detail>
                      <Detail name={words.price}>{service.price}</Detail>
                    </div>
                  </div>
                  <Button state='neutral' variant='outline' label={text.again} onClick={() => go('choosing', screen)} />
                </>
              }
              <span aria-hidden='true' className='phone-camera' />
            </div>
          </div>
        </div>

        <div className='relative z-1 w-full max-w-140 overflow-hidden rounded-xl bg-white leading-[1.4] shadow-[0_0_0_1px_rgb(24_24_27/0.07),0_1px_2px_rgb(24_24_27/0.05),0_20px_48px_rgb(0_24_92/0.3)]'>
          <div className='flex items-center gap-3 border-b border-separator px-4.5 py-3.5'>
            <Avatar alt='' fallback={dora[0]} />
            <span className='flex-1 leading-[1.35]'>
              <strong className='block font-semibold'>{text.yourDay}</strong>
              <span className='text-sm text-foreground-muted'>{text.who}</span>
            </span>
            <div inert className='max-desk:hidden'>
              <Tabs variant='segment'>
                <Tab value='day' label={words.day} />
                <Tab value='week' label={words.week} />
              </Tabs>
            </div>
          </div>
          <div ref={banner} tabIndex={-1} aria-live='polite' className={`flex min-h-19 flex-wrap items-center justify-between gap-3 px-4.5 py-3.5 transition-colors duration-240 outline-none ${BANNERS[stage]}`}>
            <span>
              <strong className='block font-semibold'>{news.title}</strong>
              <span className='text-sm text-[#46464c]'>{news.text}</span>
            </span>
            {stage === 'waiting' && (
              <span className='animate-open'>
                <Button label={words.approve} onClick={() => go('accepted', banner)} />
              </span>
            )}
          </div>
          <div className='px-4.5 pt-1.5 pb-3.5'>
            {DAY.map((hour) => (
              <div key={hour} className='grid min-h-11.5 grid-cols-[52px_1fr] items-center'>
                <span className='text-sm text-foreground-muted'>{hour}</span>
                <span className='flex h-11.5 border-t border-hairline py-1'>
                  {hour === '12:00' ?
                    <Row look='break'>{words.break}</Row>
                  : taken[hour] ?
                    <Row look='taken'>{taken[hour]}</Row>
                  : hour === time && stage !== 'choosing' ?
                    <Row look={stage}>{stage === 'waiting' ? text.waiting : visit}</Row>
                  : <Row look='free'>{words.free}</Row>}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
      <p className='mt-4 text-foreground-muted'>{text.note}</p>
    </Section>
  )
}

//#endregion

//#region Helpers

/**
 * Where the booking is: being chosen, waiting for the salon, or accepted.
 */
type Stage = 'choosing' | 'waiting' | 'accepted'

/**
 * The ground of the desk's news at each {@link Stage}.
 */
const BANNERS: Record<Stage, string> = {
  choosing: 'bg-[#f5f5f5]',
  waiting: 'bg-[#fff4df]',
  accepted: 'bg-[#def5e8]',
}

/**
 * The colours of a row of the desk's calendar: the ground, the text, and the bar at the start.
 */
const ROWS = {
  free: 'text-foreground-muted *:first:bg-transparent',
  break: 'hatch text-foreground-muted *:first:bg-transparent',
  taken: 'bg-[#dbeeff] text-[#0061b8] *:first:bg-brand',
  waiting: 'bg-[#fff4df] text-[#946004] *:first:bg-[#f5a524]',
  accepted: 'bg-brand text-snow *:first:bg-[#0061b8]',
}

/**
 * The props of {@link Detail}.
 */
type DetailProps = {
  /**
   * The name, in grey.
   */
  name: string
  /**
   * The value.
   */
  children: ReactNode
}

/**
 * A line of a booking: a name and its value, at the two ends.
 *
 * @param props - The line's props
 * @returns The line
 */
const Detail: FC<DetailProps> = ({ name, children }) => {
  return (
    <div className='flex items-center justify-between gap-2.5 py-1.75'>
      <span className='text-foreground-muted'>{name}</span>
      <span className='flex items-center gap-1.5 font-medium'>{children}</span>
    </div>
  )
}

/**
 * The props of {@link Row}.
 */
type RowProps = {
  /**
   * Its colours.
   */
  look: keyof typeof ROWS
  /**
   * Its text.
   */
  children: string
}

/**
 * What a row of the desk's calendar holds.
 *
 * @param props - The row's props
 * @returns The row
 */
const Row: FC<RowProps> = ({ look, children }) => {
  return (
    <span className={`flex flex-1 items-center gap-2.5 overflow-hidden rounded-md font-medium transition-colors duration-240 ${ROWS[look]}`}>
      <span className='w-0.75 self-stretch' />
      {children}
    </span>
  )
}

//#endregion
