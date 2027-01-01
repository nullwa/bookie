import { Avatar } from '@bookie/ui/avatar'
import { Badge } from '@bookie/ui/badge'
import { Card } from '@bookie/ui/card'
import { BookingDays, BookingTimes } from '@/components/booking'
import { Icon } from '@/components/icon'
import { useT } from '@/providers/store/i18n'

//#region Screens

/**
 * A pile of messages, as a salon gets them without Bookie.
 *
 * @returns The screen
 */
export function Messages() {
  const { beforeAfter: text, people } = useT()
  const senders = [people.hana, people.karim, people.hana, people.leila, people.olfa]
  return (
    <div className='flex min-h-100 flex-col items-start gap-0.5 overflow-hidden px-6 pt-7 pb-8 desk:min-h-0 desk:py-5'>
      <div className='flex items-center gap-2.5 pb-3'>
        <strong className='font-semibold'>{text.messages}</strong>
        <Badge state='error' variant='filled' label={text.unread} />
      </div>
      {text.chat.map((message, index) => (
        <div key={message} className={`flex w-max max-w-[92%] items-center gap-3 rounded-xl bg-white px-4.25 py-3 shadow-tile ${TILTS[index]}`}>
          <Avatar alt='' fallback={senders[index][0]} />
          <span className='min-w-0 flex-1'>
            <strong className='block font-semibold'>{senders[index]}</strong>
            <span className={index === 4 ? 'text-[#bd041b]' : 'text-foreground-muted'}>{message}</span>
          </span>
          <span className='text-sm text-foreground-muted'>{TIMES[index]}</span>
        </div>
      ))}
    </div>
  )
}

/**
 * The booking page of an example salon, with a visit just booked.
 *
 * @returns The screen
 */
export function BookingPage() {
  const t = useT()
  const { beforeAfter: text, days } = t
  return (
    <div className='grid place-items-center px-6 py-7 desk:py-5'>
      <div className='w-[min(340px,100%)]'>
        <Card
          variant='elevated'
          titleAs='p'
          media={<div className='h-19 bg-[url(/images/photo-hair.jpg)] bg-cover bg-position-[50%_34%] [image-rendering:auto]' />}
          title={t.salon}
          action={<Badge label={t.words.yourPage} state='neutral' variant='outline' />}>
          <div className='pb-5'>
            <BookingDays names={[days.tue, days.wed, days.thu, days.fri, days.sat]} first={16} chosen={18} className='mb-2.5 gap-0.5 capitalize' />
            <BookingTimes times={['10:15', '11:00', '13:30', '14:00', '15:30', '16:45']} chosen='14:00' />
          </div>
        </Card>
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

//#endregion
