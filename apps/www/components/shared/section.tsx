import type { FC, ReactNode } from 'react'

import type { LucideIcon } from 'lucide-react'

import { Badge } from '@bookie/ui/badge'

//#region Title

/**
 * The props of {@link SectionTitle}.
 */
interface SectionTitleProps {
  /**
   * The icon of the badge.
   */
  icon: LucideIcon
  /**
   * The text of the badge.
   */
  badge: string
  /**
   * The two lines.
   */
  title: string[]
}

/**
 * The opening of a section: a small badge, then a title in two lines, the second one grey.
 *
 * @param props - The title's props
 * @returns The badge and the title
 */
export const SectionTitle: FC<SectionTitleProps> = ({ icon, badge, title }) => {
  return (
    <>
      <SectionBadge icon={icon} label={badge} />
      <h2 className='mt-3 mb-6 max-w-250 text-3xl leading-[1.2] tracking-tight text-balance desk:text-4xl desk:leading-[1.2] rtl:tracking-normal'>
        {title[0]} <span className='block text-foreground-muted'>{title[1]}</span>
      </h2>
    </>
  )
}

/**
 * The props of {@link SectionBadge}.
 */
interface SectionBadgeProps {
  /**
   * Its icon.
   */
  icon: LucideIcon
  /**
   * Its text.
   */
  label: string
  /**
   * More classes.
   */
  className?: string
}

/**
 * The small badge above a title.
 *
 * @param props - The badge's props
 * @returns The badge
 */
export const SectionBadge: FC<SectionBadgeProps> = ({ icon: Icon, label, className = '' }) => {
  return <Badge state='brand' variant='filled' size='lg' radius='sm' label={label} prefix={<Icon size={16} />} className={`flex ${className}`} />
}

//#endregion

//#region Grid

/**
 * The props of {@link Grid}.
 */
interface GridProps {
  /**
   * Its {@link Tile}s.
   */
  children: ReactNode
}

/**
 * A framed grid of 12 columns, with a line between its tiles.
 *
 * @param props - The grid's props
 * @returns The grid
 */
export const Grid: FC<GridProps> = ({ children }) => {
  return <div className='grid grid-cols-12 gap-px overflow-hidden rounded-xl border border-separator bg-separator'>{children}</div>
}

/**
 * The props of {@link Tile}.
 */
interface TileProps {
  /**
   * How many of the 12 columns it takes on a desktop.
   */
  span: keyof typeof SPANS
  /**
   * More classes.
   */
  className?: string
  /**
   * Its content.
   */
  children: ReactNode
}

/**
 * A tile of a {@link Grid}. On phones it takes the whole width, or half of it for the smallest.
 *
 * @param props - The tile's props
 * @returns The tile
 */
export const Tile: FC<TileProps> = ({ span, className = 'bg-white dark:bg-eclipse', children }) => {
  return <div className={`flex min-w-0 flex-col ${SPANS[span]} ${className}`}>{children}</div>
}

/**
 * The props of {@link Caption}.
 */
interface CaptionProps {
  /**
   * The title.
   */
  title: string
  /**
   * The text.
   */
  text: string
}

/**
 * The words of a tile: a short title that runs into its text.
 *
 * @param props - The caption's props
 * @returns The caption
 */
export const Caption: FC<CaptionProps> = ({ title, text }) => {
  return (
    <div className='px-6 pt-5 pb-6 text-lg leading-[1.45] text-pretty text-foreground-muted'>
      <h3 className='inline text-lg leading-[1.45] tracking-normal text-foreground-primary'>{title}</h3> <p className='inline'>{text}</p>
    </div>
  )
}

//#endregion

//#region Helpers

/**
 * The classes for each width of a {@link Tile}.
 */
const SPANS = {
  3: 'col-span-6 desk:col-span-3',
  4: 'col-span-12 desk:col-span-4',
  6: 'col-span-12 desk:col-span-6',
  8: 'col-span-12 desk:col-span-8',
}

//#endregion
