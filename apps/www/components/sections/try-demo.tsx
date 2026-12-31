import { Button } from '@bookie/ui/button'
import { useRef, useState } from 'react'
import { useT } from '@/providers/store/i18n'
import { Icon } from '../icon'
import { MockAvatar, MockDays, MockMark, MockPair, MockSegments } from '../mock'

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

//#region Demo

/**
 * A phone and a desk that share one booking: it's chosen and asked for on the phone, then accepted at the desk.
 * Nothing leaves the page.
 *
 * @returns The panel with the two screens
 */
export function TryDemo() {
  const { try: text, words, salon, comma, people, days, haircut, blowDry, colour } = useT()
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
    <div className='pixels grid items-center justify-items-center overflow-hidden rounded-xl bg-[#0070ff] bg-[url(/images/sky-demo.png)] bg-cover bg-center px-4 pt-5 pb-4 desk:grid-cols-2 desk:p-6'>
      <div className='phone'>
        <i className='top-[142px] left-[-2.5px] h-[26px]' />
        <i className='top-[192px] left-[-2.5px] h-[52px]' />
        <i className='top-[256px] left-[-2.5px] h-[52px]' />
        <i className='top-[226px] right-[-2.5px] h-[84px]' />
        <div className='phone-bezel'>
          <div ref={screen} tabIndex={-1} className='relative flex h-full flex-col gap-4 overflow-hidden rounded-t-[46px] bg-white px-4.5 pb-7 outline-none *:flex-none desk:gap-5 desk:pb-5'>
            <PhoneStatus />
            <div aria-hidden='true' className='-mx-4.5 h-[142px] bg-[linear-gradient(rgb(255_255_255/0.55),rgb(255_255_255/0)_46%),url(/images/photo-hair.jpg)] bg-cover bg-[50%_34%]' />
            <div className='flex items-center gap-3'>
              <MockMark name={salon} className='-mt-7.5 size-12 rounded-xl text-2xl ring-3 ring-white' />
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
                      className='group flex min-h-[49px] w-full cursor-pointer items-center gap-2.5 border-b border-hairline px-3 py-1.5 text-start transition-colors -outline-offset-3 active:bg-[#f5f5f5] aria-pressed:bg-[#f5f5f5]'
                    >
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
                  <MockDays names={[days.thu, days.fri, days.sat, days.sun, days.mon]} first={18} chosen={18} className='gap-1' />
                </div>
                <div className='grid grid-cols-3 gap-1.5'>
                  {TIMES.map((item) => (
                    <button
                      key={item}
                      type='button'
                      aria-pressed={item === time}
                      onClick={() => setTime(item)}
                      className='min-h-10 cursor-pointer rounded-lg border border-[#dddee0] bg-white font-medium transition-[scale,background-color,border-color] duration-150 ease-soft select-none motion-safe:active:scale-97 aria-pressed:border-brand aria-pressed:bg-brand aria-pressed:text-snow not-aria-pressed:hover:bg-[#f5f5f5]'
                    >
                      {item}
                    </button>
                  ))}
                </div>
                <div className='-mx-4.5 mt-auto flex items-center gap-3 border-t border-hairline px-4.5 pt-3'>
                  <span className='flex-1 leading-[1.3]'>
                    <strong className='block text-lg leading-[1.3] font-semibold'>{service.price}</strong>
                    <span className='text-sm text-foreground-muted'>{service.name}</span>
                  </span>
                  <Button state='brand' radius='rounded' label={text.ask.replace('{time}', time)} onClick={() => go('waiting', screen)} className='h-11.5 px-4.5 font-semibold motion-safe:active:scale-97' />
                </div>
              </>
            : <>
                <div className='my-auto grid animate-arrive justify-items-center gap-3 text-center'>
                  <span className={`grid size-15 place-items-center rounded-full transition-colors duration-240 ${stage === 'accepted' ? 'bg-[#def5e8] text-[#057a39]' : 'bg-[#fff4df] text-[#946004]'}`}>
                    <Icon name={stage === 'accepted' ? 'check' : 'clock'} size={30} stroke={2.2} />
                  </span>
                  <strong className='text-2xl leading-normal font-semibold'>{stage === 'accepted' ? words.booked : text.sent}</strong>
                  <div className='mt-1.5 w-full rounded-xl px-3.5 py-1.5 leading-[1.4] inset-ring inset-ring-separator'>
                    <MockPair name={words.service}>{service.name}</MockPair>
                    <MockPair name={words.time}>{time}</MockPair>
                    <MockPair name={words.with}>{dora}</MockPair>
                    <MockPair name={words.price}>{service.price}</MockPair>
                  </div>
                </div>
                <Button state='neutral' variant='outline' radius='lg' label={text.again} onClick={() => go('choosing', screen)} className='h-12 motion-safe:active:scale-97' />
              </>
            }
            <span aria-hidden='true' className='phone-camera' />
          </div>
        </div>
      </div>

      <div className='relative z-1 w-full max-w-[560px] overflow-hidden rounded-xl bg-white leading-[1.4] shadow-[0_0_0_1px_rgb(24_24_27/0.07),0_1px_2px_rgb(24_24_27/0.05),0_20px_48px_rgb(0_24_92/0.3)]'>
        <div className='flex items-center gap-3 border-b border-separator px-4.5 py-3.5'>
          <MockAvatar name={dora} size='size-9' />
          <span className='flex-1 leading-[1.35]'>
            <strong className='block font-semibold'>{text.yourDay}</strong>
            <span className='text-sm text-foreground-muted'>{text.who}</span>
          </span>
          <span aria-hidden='true'>
            <MockSegments items={[words.day, words.week]} className='hidden desk:inline-flex' />
          </span>
        </div>
        <div ref={banner} tabIndex={-1} aria-live='polite' className={`flex min-h-19 flex-wrap items-center justify-between gap-3 px-4.5 py-3.5 transition-colors duration-240 outline-none ${BANNERS[stage]}`}>
          <span>
            <strong className='block font-semibold'>{news.title}</strong>
            <span className='text-sm text-[#46464c]'>{news.text}</span>
          </span>
          {stage === 'waiting' && <Button radius='lg' label={words.approve} onClick={() => go('accepted', banner)} className='h-11 animate-open px-5 motion-safe:active:scale-97' />}
        </div>
        <div className='px-4.5 pt-1.5 pb-3.5'>
          {DAY.map((hour) => (
            <div key={hour} className='grid min-h-[46px] grid-cols-[52px_1fr] items-center'>
              <span className='text-sm text-foreground-muted'>{hour}</span>
              <span className='flex h-[46px] border-t border-hairline py-1'>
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
 * What a row of the desk's calendar holds.
 *
 * @param props - The row's props
 * @param props.look - Its colours
 * @param props.children - Its text
 * @returns The row
 */
function Row({ look, children }: { look: keyof typeof ROWS; children: string }) {
  return (
    <span className={`flex flex-1 items-center gap-2.5 overflow-hidden rounded-md font-medium transition-colors duration-240 ${ROWS[look]}`}>
      <span className='w-[3px] self-stretch' />
      {children}
    </span>
  )
}

/**
 * The hour, the signal and the battery, at the top of the phone.
 *
 * @returns The line
 */
function PhoneStatus() {
  return (
    <div aria-hidden='true' className='absolute inset-x-0 top-2.5 z-1 flex h-[27px] items-center justify-between ps-8 pe-6 leading-none font-semibold'>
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
  )
}

//#endregion
