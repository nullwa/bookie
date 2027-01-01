'use client'

import { CalendarDays } from 'lucide-react'
import type { ReactNode } from 'react'
import { useI18N } from '@/providers/i18n-provider'
import { Picture } from '@/components/shared/picture'
import { Caption, Grid, SectionTitle, Tile } from '@/components/shared/section'

//#region Section

/**
 * The features, on the only dark ground of the page: five screens, then four limits.
 * The `dark` class gives the lines and the texts their dark colours.
 *
 * @returns The section
 */
export function Features() {
  const { features: text } = useI18N().t
  return (
    <section id='features' className='dark bg-eclipse text-snow'>
      <div className='column py-12.5 desk:py-16'>
        <SectionTitle icon={CalendarDays} badge={text.badge} title={text.title} />
        <Grid>
          <Tile span={8}>
            <Scene className='bg-[#0061b8] bg-[url(/images/sky-feature-1.png)] bg-size-[max(100%,768px)]'>
              <Picture name='bookings' />
            </Scene>
            <Caption {...text.bookings} />
          </Tile>
          <Tile span={4}>
            <Scene className='bg-[#050f22] bg-[url(/images/sky-feature-2-night.png)] bg-size-[max(100%,426px)]'>
              <Picture name='night' />
            </Scene>
            <Caption {...text.night} />
          </Tile>
          <Tile span={4}>
            <Scene className='bg-[#2a8bec] bg-[url(/images/sky-feature-3.png)] bg-size-[max(100%,426px)]'>
              <Picture name='team' />
            </Scene>
            <Caption {...text.access} />
          </Tile>
          <Tile span={4}>
            <Scene className='bg-[#8cc6fe] bg-[url(/images/sky-feature-4.png)] bg-size-[max(100%,426px)]'>
              <Picture name='reminder' />
            </Scene>
            <Caption {...text.reminders} />
          </Tile>
          <Tile span={4}>
            <Scene className='bg-[#0a2a52] bg-[url(/images/sky-feature-5.png)] bg-size-[max(100%,426px)]'>
              <Picture name='closure' />
            </Scene>
            <Caption {...text.plans} />
          </Tile>
          {text.limits.map(({ name, value }) => (
            <Tile key={name} span={3}>
              <p className='px-6 py-4.5 leading-[1.45] text-foreground-muted'>
                {name}
                <strong className='block font-semibold text-snow'>{value}</strong>
              </p>
            </Tile>
          ))}
        </Grid>
      </div>
    </section>
  )
}

//#endregion

//#region Helpers

/**
 * The sky behind a picture.
 *
 * @param props - The scene's props
 * @param props.className - The classes of the sky
 * @param props.children - The picture
 * @returns The scene
 */
function Scene({ className, children }: { className: string; children: ReactNode }) {
  return <div className={`pixels flex-none overflow-hidden bg-top ${className}`}>{children}</div>
}

//#endregion
