'use client'

import type { FC } from 'react'
import { useRef, useState } from 'react'

import { Check, Clock, Pointer } from 'lucide-react'

import { Alert } from '@bookie/ui/alert'
import { Avatar } from '@bookie/ui/avatar'
import { Button } from '@bookie/ui/button'
import { Radio, RadioGroup } from '@bookie/ui/radio'
import { Tab, Tabs } from '@bookie/ui/tabs'

import { BookingTimes } from '@/components/shared/booking'
import { Section } from '@/components/shared/section'

import { DAY, NEWS, ROWS, TIMES } from '@/constants/try'

import { useI18N } from '@/providers/i18n-provider'

/**
 * "Try it": a phone and a desk that share one booking. It's chosen and asked for on the phone, then accepted at the desk.
 * Nothing leaves the page.
 *
 * @returns The section
 */
export const Try: FC = () => {
  const { try: text, words, comma, people, days, page } = useI18N().t
  const { dora, hana } = people
  const { name: salon, services } = page.trades.salon
  const [haircut, blowDry] = services
  // The bookings already in the calendar, by time.
  const taken: Record<string, string> = {
    '9:45': people.leila + comma + haircut.name.toLowerCase(),
    '14:15': people.salma + comma + blowDry.name.toLowerCase(),
  }

  const [chosen, setChosen] = useState(0)
  const [time, setTime] = useState('13:30')
  const [stage, setStage] = useState<StageType>('choosing')
  const screen = useRef<HTMLDivElement>(null)
  const banner = useRef<HTMLDivElement>(null)

  const service = services[chosen]
  const visit = hana + comma + service.name.toLowerCase()
  const news = {
    choosing: text.empty,
    waiting: { title: visit + comma + time, text: text.held },
    accepted: text.done,
  }[stage]

  // What a row of the calendar holds: its look and its text.
  const rowAt = (hour: string): [keyof typeof ROWS, string] => {
    if (hour === '12:00') return ['break', words.break]
    if (taken[hour]) return ['taken', taken[hour]]
    if (hour === time && stage !== 'choosing') return [stage, stage === 'waiting' ? text.waiting : visit]
    return ['free', words.free]
  }

  // The button that was pressed leaves the page: the keyboard carries on from the screen it was in.
  const go = (next: StageType, place: typeof screen) => {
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
                  <RadioGroup aria-label={words.service} state='brand' value={service.name} onValueChange={(name) => setChosen(services.findIndex((item) => item.name === name))}>
                    {services.map(({ name, duration, price }) => (
                      <Radio key={name} value={name} label={name} description={duration + comma + price} />
                    ))}
                  </RadioGroup>
                  <div aria-hidden='true'>
                    <div className='flex gap-1 text-sm leading-tight'>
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
                      <span key={stage} className='transition-[scale,opacity] duration-200 ease-soft starting:opacity-0 motion-safe:starting:scale-75'>
                        {stage === 'accepted' ?
                          <Check size={30} strokeWidth={2.2} />
                        : <Clock size={30} strokeWidth={2.2} />}
                      </span>
                    </span>
                    <strong className='text-2xl leading-normal font-semibold'>{stage === 'accepted' ? words.booked : text.sent}</strong>
                    <div className='mt-1.5 w-full rounded-xl px-3.5 py-1.5 leading-[1.4] inset-ring inset-ring-separator'>
                      {[
                        [words.service, service.name],
                        [words.time, time],
                        [words.with, dora],
                        [words.price, service.price],
                      ].map(([name, value]) => (
                        <div key={name} className='flex items-center justify-between gap-2.5 py-1.75'>
                          <span className='text-foreground-muted'>{name}</span>
                          <span className='flex items-center gap-1.5 font-medium'>{value}</span>
                        </div>
                      ))}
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
          <div ref={banner} tabIndex={-1} className='px-4.5 pt-3.5 outline-none'>
            <Alert variant='filled' layout='inline' state={NEWS[stage]} title={news.title} actions={stage === 'waiting' && <Button label={words.approve} onClick={() => go('accepted', banner)} />}>
              {news.text}
            </Alert>
          </div>
          <div className='px-4.5 pt-1.5 pb-3.5'>
            {DAY.map((hour) => {
              const [look, label] = rowAt(hour)
              return (
                <div key={hour} className='grid min-h-11.5 grid-cols-[52px_1fr] items-center'>
                  <span className='text-sm text-foreground-muted'>{hour}</span>
                  <span className='flex h-11.5 border-t border-hairline py-1'>
                    <span className={`flex flex-1 items-center gap-2.5 overflow-hidden rounded-md font-medium transition-colors duration-240 ${ROWS[look]}`}>
                      <span className='w-0.75 self-stretch' />
                      {label}
                    </span>
                  </span>
                </div>
              )
            })}
          </div>
        </div>
      </div>
      <p className='mt-4 text-foreground-muted'>{text.note}</p>
    </Section>
  )
}
