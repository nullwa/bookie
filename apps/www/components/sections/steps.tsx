import { Avatar } from '@bookie/ui/avatar'
import { Button } from '@bookie/ui/button'
import { Card } from '@bookie/ui/card'
import { Switch } from '@bookie/ui/switch'
import type { ReactNode } from 'react'
import { useT } from '@/providers/store/i18n'
import { BookingDays, BookingTimes } from '../booking'
import { Icon, type IconName } from '../icon'
import { SectionTitle } from '../section'
import { StepsPlayer } from './steps-player'

//#region Section

/**
 * "How it works": four steps, each with a picture of its screen.
 *
 * @returns The section
 */
export function Steps() {
  const t = useT()
  return (
    <section className='column py-11 desk:py-16'>
      <SectionTitle icon='steps' badge={t.steps.badge} title={t.steps.title} />
      <StepsPlayer pictures={[<Services key='services' />, <Times key='times' />, <Answer key='answer' />, <Notices key='notices' />]} />
    </section>
  )
}

//#endregion

//#region Pictures

/**
 * The first step: the list of services.
 *
 * @returns The screen
 */
function Services() {
  const t = useT()
  const bars = ['bg-brand', 'bg-[#f5a524]', 'bg-[#9152d5]']
  return (
    <Screen
      title={t.words.services}
      action={<Button label={t.steps.add} state='neutral' variant='outline' prefix={<Icon name='plus' stroke={2.2} />} />}
    >
      <div className='grid gap-2'>
        {[t.haircut, t.blowDry, t.colour].map(({ name, duration, price }, index) => (
          <div key={name} className='flex items-center gap-2.5 rounded-lg bg-white px-3.5 py-2.5 ring ring-eclipse/6'>
            <span className={`w-[3px] self-stretch rounded-xs ${bars[index]}`} />
            <span className='flex-1'>
              <strong className='block font-medium'>{name}</strong>
              <span className='text-foreground-muted'>{duration}</span>
            </span>
            <strong className='font-semibold'>{price}</strong>
          </div>
        ))}
      </div>
    </Screen>
  )
}

/**
 * The second step: the free times of a day.
 *
 * @returns The screen
 */
function Times() {
  const t = useT()
  const { days } = t
  return (
    <Screen title={t.steps.pick}>
      <div className='rounded-lg bg-white p-2.5 ring ring-eclipse/6'>
        <BookingDays names={[days.tue, days.wed, days.thu, days.fri, days.sat]} first={16} chosen={18} className='mb-2.5 gap-0.5 border-b border-hairline pb-2.5' />
        <BookingTimes times={['10:15', '11:00', '13:30', '14:00', '15:30', '16:45', '17:15', '18:00', '18:30']} chosen='14:00' />
      </div>
    </Screen>
  )
}

/**
 * The third step: a request, and the switch that confirms them alone.
 *
 * @returns The screen
 */
function Answer() {
  const t = useT()
  return (
    <Screen title={t.words.newRequest}>
      <Card>
        <div className='flex items-center gap-2.5 pb-2.25'>
          <Avatar alt='' fallback={t.people.hana[0]} />
          <span>
            <strong className='block font-semibold'>{t.people.hana}</strong>
            <span className='text-foreground-muted'>{t.steps.when}</span>
          </span>
        </div>
        <div className='flex justify-between border-t border-hairline py-2.25'>
          <span className='text-foreground-muted'>{t.steps.withDora}</span>
          <strong className='font-semibold'>{t.haircut.price}</strong>
        </div>
        <div className='grid grid-cols-2 gap-2 border-b border-hairline pb-3'>
          <Button label={t.words.decline} state='neutral' variant='outline' />
          <Button label={t.words.approve} />
        </div>
        <div className='flex items-center justify-between pt-3'>
          {t.steps.auto}
          <Switch aria-label={t.steps.auto} state='brand' defaultChecked />
        </div>
      </Card>
    </Screen>
  )
}

/**
 * The fourth step: the e-mails the customer gets.
 *
 * @returns The screen
 */
function Notices() {
  const t = useT()
  const { steps: text } = t
  const notices: { icon: IconName; colours: string; title: string; time: string; text: string }[] = [
    { icon: 'clock', colours: 'bg-[#fff4df] text-[#946004]', ...text.received, text: text.when },
    { icon: 'check', colours: 'bg-[#def5e8] text-[#057a39]', title: t.words.booked, ...text.accepted },
    { icon: 'mail', colours: 'bg-[#dbeeff] text-[#0061b8]', ...text.reminder },
  ]
  return (
    <Screen title={text.notifications}>
      <div className='grid gap-2'>
        {notices.map((notice) => (
          <div key={notice.icon} className='flex items-center gap-2.5 rounded-lg bg-white px-3 py-[9px] ring ring-eclipse/6'>
            <span className={`grid size-7.5 flex-none place-items-center rounded-lg ${notice.colours}`}>
              <Icon name={notice.icon} size={15} />
            </span>
            <span className='min-w-0 flex-1'>
              <span className='flex items-center justify-between gap-1.5 whitespace-nowrap'>
                <strong className='font-semibold'>{notice.title}</strong>
                <span className='text-sm text-foreground-muted'>{notice.time}</span>
              </span>
              <span className='text-foreground-muted'>{notice.text}</span>
            </span>
          </div>
        ))}
      </div>
    </Screen>
  )
}

//#endregion

//#region Helpers

/**
 * A small screen with a title, over the edge of a pale one.
 *
 * @param props - The screen's props
 * @param props.title - Its title
 * @param props.action - What stands at the other end of the title. Three dots when left out
 * @param props.children - Its content
 * @returns The screen
 */
function Screen({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <div className='relative rounded-lg bg-[#f5f5f5] p-4 leading-[1.4] tabular-nums desk:p-5'>
      <div className='mb-3.5 flex min-h-7 items-center gap-2.5 text-lg leading-[1.4] font-semibold'>
        <i className='h-4 w-0.5 rounded-xs bg-brand' />
        <strong className='flex-1 font-semibold'>{title}</strong>
        {action ?? <span className='text-foreground-muted'>•••</span>}
      </div>
      {children}
    </div>
  )
}

//#endregion
