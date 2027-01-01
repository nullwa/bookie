'use client'

import type { FC, ReactNode } from 'react'

import { MessagesSquare } from 'lucide-react'

import { Picture } from '@/components/shared/picture'
import { Caption, Grid, SectionTitle, Tile } from '@/components/shared/section'

import { useI18N } from '@/providers/i18n-provider'

//#region Section

/**
 * "Before and after": a pile of messages next to a booking page, then three things that follow from it.
 *
 * @returns The section
 */
export const BeforeAfter: FC = () => {
  const { beforeAfter: text } = useI18N().t
  return (
    <section className='column py-11 desk:pt-22 desk:pb-16'>
      <SectionTitle icon={MessagesSquare} badge={text.badge} title={text.title} />
      <Grid>
        <Tile span={6}>
          <div className='flex-1 bg-[#f5f5f5]'>
            <Picture name='messages' />
          </div>
          <Caption {...text.before} />
        </Tile>

        <Tile span={6}>
          <div className='pixels grid flex-1 content-center overflow-hidden bg-[#0061b8] bg-[url(/images/sky-before-after.png)] bg-size-[max(100%,580px)] bg-bottom'>
            <Picture name='booking-page' />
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
 * The props of {@link Reason}.
 */
interface ReasonProps {
  /**
   * The shapes of the drawing, in a box of 64 by 64.
   */
  picture: ReactNode
  /**
   * Its title.
   */
  title: string
  /**
   * Its text.
   */
  text: string
}

/**
 * A tile with a small drawing over its words.
 *
 * @param props - The tile's props
 * @returns The tile
 */
const Reason: FC<ReasonProps> = ({ picture, title, text }) => {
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
const Stack: FC = () => {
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
const Lock: FC = () => {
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
const Envelope: FC = () => {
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
