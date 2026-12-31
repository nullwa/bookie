import { Badge } from '@bookie/ui/badge'
import type { ReactNode } from 'react'
import { useT } from '@/providers/store/i18n'
import { Icon } from '../icon'
import { MockAvatar, MockCard, MockDays, MockHead, MockTimes } from '../mock'
import { Caption, Grid, SectionTitle, Tile } from '../section'

//#region Section

/**
 * "Before and after": a pile of messages next to a booking page, then three things that follow from it.
 *
 * @returns The section
 */
export function BeforeAfter() {
  const t = useT()
  const { beforeAfter: text, people, days } = t
  const senders = [people.hana, people.karim, people.hana, people.leila, people.olfa]

  return (
    <section className='column py-11 desk:pt-[18px] desk:pb-16'>
      <SectionTitle icon='chat' badge={text.badge} title={text.title} />
      <Grid>
        <Tile span={6}>
          <div aria-hidden='true' className='flex min-h-100 flex-1 flex-col items-start gap-0.5 overflow-hidden bg-[#f5f5f5] px-6 pt-7 pb-8 desk:min-h-0 desk:py-5'>
            <div className='flex items-center gap-2.5 pb-3'>
              <strong className='font-semibold'>{text.messages}</strong>
              <Badge state='error' variant='filled' size='md' radius='sm' label={text.unread} />
            </div>
            {text.chat.map((message, index) => (
              <div key={message} className={`flex w-max max-w-[92%] items-center gap-3 rounded-xl bg-white px-[17px] py-3 shadow-tile ${TILTS[index]}`}>
                <MockAvatar name={senders[index]} tone={index === 4 ? 'red' : 'grey'} size='size-[34px]' />
                <span className='min-w-0 flex-1'>
                  <strong className='block font-semibold'>{senders[index]}</strong>
                  <span className={index === 4 ? 'text-[#bd041b]' : 'text-foreground-muted'}>{message}</span>
                </span>
                <span className='text-sm text-foreground-muted'>{TIMES[index]}</span>
              </div>
            ))}
          </div>
          <Caption {...text.before} />
        </Tile>

        <Tile span={6}>
          <div aria-hidden='true' className='pixels grid flex-1 place-items-center overflow-hidden bg-[#0061b8] bg-[url(/images/sky-before-after.png)] bg-size-[max(100%,580px)] bg-bottom px-6 py-7 desk:py-5'>
            <div className='w-[min(340px,100%)]'>
              <MockCard className='text-sm leading-[1.4]'>
                <div className='h-19 bg-[url(/images/photo-hair.jpg)] bg-cover bg-[50%_34%] [image-rendering:auto]' />
                <MockHead>
                  <strong className='text-base font-semibold'>{t.salon}</strong>
                  <span className='text-foreground-muted'>{t.words.yourPage}</span>
                </MockHead>
                <div className='px-3.5 pt-2.5 pb-8'>
                  <MockDays names={[days.tue, days.wed, days.thu, days.fri, days.sat]} first={16} chosen={18} className='mb-2.5 gap-0.5 capitalize' />
                  <MockTimes times={['10:15', '11:00', '13:30', '14:00', '15:30', '16:45']} />
                </div>
              </MockCard>
              <div className='relative -mx-3 -mt-4.5 flex items-center gap-3 rounded-xl bg-white px-4.5 py-4 shadow-[0_0_0_1px_rgb(24_24_27/0.07),0_2px_4px_rgb(24_24_27/0.06),0_16px_36px_rgb(12_34_60/0.16)]'>
                <span className='grid size-9.5 flex-none place-items-center rounded-lg bg-brand text-white'>
                  <Icon name='check' size={19} stroke={2.2} />
                </span>
                <span className='flex-1'>
                  <strong className='block font-semibold'>{text.booked}</strong>
                  <span className='text-foreground-muted'>{text.bookedFrom}</span>
                </span>
              </div>
            </div>
          </div>
          <Caption {...text.after} />
        </Tile>

        <Reason picture={<Stack />} {...text.calm} />
        <Reason picture={<Lock />} {...text.single} />
        <Reason picture={<Envelope />} {...text.reminder} />
      </Grid>
    </section>
  )
}

//#endregion

//#region Helpers

/**
 * The hours of the messages.
 */
const TIMES = ['9:12', '9:26', '9:40', '10:05', '10:18']

/**
 * The place and the angle of each message of the pile. They mirror in Arabic.
 */
const TILTS = ['-rotate-[2.5deg] rtl:rotate-[2.5deg]', 'self-end rotate-[1.5deg] rtl:-rotate-[1.5deg]', 'self-center -rotate-[1.5deg] rtl:rotate-[1.5deg]', 'self-end rotate-3 rtl:-rotate-3', '-rotate-3 rtl:rotate-3']

/**
 * A tile with a small drawing over its words.
 *
 * @param props - The tile's props
 * @param props.picture - The shapes of the drawing, in a box of 64 by 64
 * @param props.title - Its title
 * @param props.text - Its text
 * @returns The tile
 */
function Reason({ picture, title, text }: { picture: ReactNode; title: string; text: string }) {
  return (
    <Tile span={4}>
      <svg viewBox='0 0 64 64' aria-hidden='true' className='ms-6 mt-6 -mb-1 size-16 desk:size-13'>
        {picture}
      </svg>
      <Caption title={title} text={text} />
    </Tile>
  )
}

/**
 * A stack of requests, seen from above.
 *
 * @returns The shapes
 */
function Stack() {
  return (
    <>
      <path fill='#419afe' d='M32 26l26 15-26 15L6 41z' />
      <path fill='#0272d5' d='M6 41l26 15v5L6 46z' />
      <path fill='#0061b8' d='M58 41L32 56v5l26-15z' />
      <path fill='#419afe' d='M32 15l26 15-26 15L6 30z' />
      <path fill='#0272d5' d='M6 30l26 15v5L6 35z' />
      <path fill='#0061b8' d='M58 30L32 45v5l26-15z' />
      <path fill='#dbeeff' d='M32 4l26 15-26 15L6 19z' />
      <path fill='#419afe' d='M6 19l26 15v5L6 24z' />
      <path fill='#0272d5' d='M58 19L32 34v5l26-15z' />
      <g transform='matrix(.866 .5 -.866 .5 32 4)' fill='#0272d5'>
        <circle cx='9' cy='9' r='4' />
        <path d='M16 7.5h9v3h-9zM5 17h20v3H5zM5 23h13v3H5z' />
      </g>
    </>
  )
}

/**
 * A closed lock, seen from above.
 *
 * @returns The shapes
 */
function Lock() {
  return (
    <>
      <path fill='#dbeeff' d='M26 17l24.2 14-12.1 7-24.2-14z' />
      <g fill='none' strokeWidth='4.5'>
        <path stroke='#0061b8' transform='matrix(.866 .5 0 1 22.4 19.1)' d='M6 0v-11a8 8 0 0 1 16 0V0' />
        <path stroke='#0272d5' transform='matrix(.866 .5 0 1 20 20.5)' d='M6 0v-11a8 8 0 0 1 16 0V0' />
      </g>
      <path fill='#419afe' d='M13.9 24l24.2 14v24L13.9 48z' />
      <path fill='#0272d5' d='M50.2 31l-12.1 7v24l12.1-7z' />
      <g transform='matrix(.866 .5 0 1 13.9 24)' fill='#fff'>
        <circle cx='14' cy='10' r='3.2' />
        <path d='M12.6 11h2.8v7h-2.8z' />
      </g>
    </>
  )
}

/**
 * An envelope, seen from the side.
 *
 * @returns The shapes
 */
function Envelope() {
  return (
    <>
      <path fill='#b5dbff' d='M18.2 8l32.9 19-5.2 3L13 11z' />
      <path fill='#419afe' d='M13 11l32.9 19v26L13 37z' />
      <path fill='#0061b8' d='M51.1 27l-5.2 3v26l5.2-3z' />
      <g transform='matrix(.866 .5 0 1 13 11)'>
        <path fill='none' stroke='#0272d5' strokeWidth='1.5' d='M1 25l13-13M37 25L24 12' />
        <path fill='#dbeeff' d='M0 0h38L19 16z' />
      </g>
    </>
  )
}

//#endregion
