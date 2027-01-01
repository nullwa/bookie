'use client'

import type { FC } from 'react'

import { CalendarDays } from 'lucide-react'

import { Picture } from '@/components/shared/picture'
import { Grid, Section, Tile } from '@/components/shared/section'

import { useI18N } from '@/providers/i18n-provider'

//#region Section

/**
 * The features, on the only dark ground of the page: five screens, then four limits.
 * The `dark` class gives the lines and the texts their dark colours.
 *
 * @returns The section
 */
export const Features: FC = () => {
  const { features: text } = useI18N().t
  return (
    <Section id='features' icon={CalendarDays} badge={text.badge} title={text.title} className='dark bg-eclipse text-snow'>
      <Grid>
        {SCREENS.map(({ name, words, span, sky }) => (
          <Tile key={name} span={span} {...text[words]}>
            <div className={`pixels flex-none overflow-hidden bg-top ${sky}`}>
              <Picture name={name} />
            </div>
          </Tile>
        ))}
        {text.limits.map(({ name, value }) => (
          <Tile key={name} span={3}>
            <p className='px-6 py-4.5 leading-[1.45] text-foreground-muted'>
              {name}
              <strong className='block font-semibold text-snow'>{value}</strong>
            </p>
          </Tile>
        ))}
      </Grid>
    </Section>
  )
}

//#endregion

//#region Helpers

/**
 * The screens, in order: the name of the picture, the words under it, its width and the sky behind it.
 */
const SCREENS = [
  { name: 'bookings', words: 'bookings', span: 8, sky: 'bg-[#0061b8] bg-[url(/images/sky-feature-1.png)] bg-size-[max(100%,768px)]' },
  { name: 'night', words: 'night', span: 4, sky: 'bg-[#050f22] bg-[url(/images/sky-feature-2-night.png)] bg-size-[max(100%,426px)]' },
  { name: 'team', words: 'access', span: 4, sky: 'bg-[#2a8bec] bg-[url(/images/sky-feature-3.png)] bg-size-[max(100%,426px)]' },
  { name: 'reminder', words: 'reminders', span: 4, sky: 'bg-[#8cc6fe] bg-[url(/images/sky-feature-4.png)] bg-size-[max(100%,426px)]' },
  { name: 'closure', words: 'plans', span: 4, sky: 'bg-[#0a2a52] bg-[url(/images/sky-feature-5.png)] bg-size-[max(100%,426px)]' },
] as const

//#endregion
