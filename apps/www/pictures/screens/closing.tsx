import { Avatar } from '@bookie/ui/avatar'
import { BookingStatus } from '@/components/booking'
import { useT } from '@/providers/store/i18n'

/**
 * A first booking, under its date.
 *
 * @returns The screen
 */
export function Closing() {
  const t = useT()
  const { closing: text } = t
  return (
    <div className='grid overflow-hidden rounded-xl bg-white text-eclipse tabular-nums desk:grid-cols-[168px_minmax(0,1fr)]'>
      <div className='flex items-center justify-between bg-[#dbeeff] px-4.5 py-2 text-xl leading-[1.3] font-semibold text-[#0061b8] desk:flex-col desk:items-start desk:px-5.5 desk:py-4.5'>
        <span>{text.weekday}</span>
        <span>
          <b className='text-[26px] leading-none font-semibold tracking-[-0.035em] desk:block desk:text-[60px]'>19</b> {text.month}
        </span>
      </div>
      <div className='flex flex-col gap-2.5 px-4.5 py-4 leading-[1.4] desk:px-5.5 desk:py-4.5'>
        <div className='flex flex-wrap items-center justify-between gap-x-3 gap-y-1'>
          <strong className='text-2xl leading-normal font-semibold tracking-tight rtl:tracking-normal'>{text.when}</strong>
          <BookingStatus label={text.confirmed} />
        </div>
        <div className='flex items-center gap-3 leading-[1.35]'>
          <Avatar alt='' fallback={t.people.hana[0]} />
          <span>
            <strong className='block font-semibold'>{t.people.hana}</strong>
            <span className='text-foreground-muted'>{text.from}</span>
          </span>
        </div>
        <div className='mt-auto'>
          {[
            [t.words.service, text.service],
            [t.words.with, t.people.dora],
            [t.words.price, t.colour.price],
          ].map(([name, value]) => (
            <div key={name} className='flex justify-between gap-3 border-t border-hairline py-2 font-medium last:pb-0 max-desk:nth-2:hidden'>
              <span className='font-normal text-foreground-muted'>{name}</span>
              {value}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
