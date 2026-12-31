import { Avatar } from '@bookie/ui/avatar'
import { useT } from '@/providers/store/i18n'
import { BookingStatus } from '../booking'
import { LinkButton } from '../link-button'
import { LINKS } from '../links'
import { SectionBadge } from '../section'

/**
 * The last section: the invitation to start, next to a first booking.
 *
 * @returns The section
 */
export function Closing() {
  const t = useT()
  const { closing: text } = t
  return (
    <section className='flutes bleed flex flex-col items-center gap-7 overflow-hidden py-11 text-white desk:flex-row desk:justify-center desk:gap-14 desk:py-15 **:focus-visible:outline-white'>
      <div className='flex min-w-0 flex-col items-center gap-4 text-center desk:flex-[0_1_576px] desk:items-start desk:gap-5 desk:text-start'>
        <SectionBadge icon='sparkle' label={text.badge} className='border-white/10 bg-white/10 text-snow' />
        <h2 className='max-w-150 text-4xl leading-[1.05] tracking-[-0.035em] text-balance desk:text-5xl desk:leading-[1.05] rtl:leading-tight rtl:tracking-normal'>
          {text.title[0]} <span className='block text-[#cfe7ff]'>{text.title[1]}</span>
        </h2>
        <p className='text-xl leading-normal'>{text.text}</p>
        <div className='flex flex-wrap justify-center gap-2.5 desk:mt-2'>
          <LinkButton tone='light' href={LINKS.signUp}>
            {t.actions.signUp}
          </LinkButton>
          <LinkButton tone='glass' href='#try'>
            {t.actions.try}
          </LinkButton>
        </div>
      </div>

      <div
        aria-hidden='true'
        className='grid w-full max-w-155 min-w-0 overflow-hidden rounded-xl bg-white text-start text-eclipse tabular-nums shadow-[0_0_0_7px_rgb(255_255_255/0.5),0_24px_60px_rgb(12_34_60/0.18)] desk:flex-[0_1_520px] desk:grid-cols-[168px_minmax(0,1fr)]'>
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
    </section>
  )
}
