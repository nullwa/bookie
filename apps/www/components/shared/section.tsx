import type { FC, ReactNode } from 'react'

import type { LucideIcon } from 'lucide-react'

import { Badge } from '@bookie/ui/badge'

//#region Section

/**
 * The props of {@link Section}.
 */
type SectionProps = {
  /**
   * Its name in the address, for the links that lead to it.
   */
  id?: string
  /**
   * The icon of the badge.
   */
  icon: LucideIcon
  /**
   * The text of the badge.
   */
  badge: string
  /**
   * The title, in two lines. The second one is grey.
   */
  title: string[]
  /**
   * Buttons across from the title.
   */
  actions?: ReactNode
  /**
   * How the content is placed:
   * - `column`: under the title, in the column of the page
   * - `split`: beside the title on a desktop, in two halves
   * - `bleed`: under the title, free to run to the edges of the window
   */
  layout?: 'column' | 'split' | 'bleed'
  /**
   * More classes, such as its background.
   */
  className?: string
  /**
   * Its content.
   */
  children: ReactNode
}

/**
 * A section of the page: a small badge, a title in two lines, then its content.
 *
 * @param props - The section's props
 * @returns The section
 *
 * @example
 * <Section id='pricing' icon={Tag} badge={text.badge} title={text.title}>
 *   <Plans />
 * </Section>
 */
export const Section: FC<SectionProps> = ({ id, icon: Icon, badge, title, actions, layout = 'column', className = '', children }) => {
  return (
    <section id={id} className={`py-11 desk:py-16 ${className}`}>
      <div className={`column ${layout === 'split' ? 'grid gap-x-16 desk:grid-cols-2' : ''}`}>
        <div className='flex items-end justify-between gap-8 self-start'>
          <div>
            <Badge state='brand' variant='filled' size='lg' radius='sm' label={badge} prefix={<Icon size={16} />} className='flex' />
            <h2 className='mt-3 mb-6 max-w-250 text-3xl leading-[1.2] tracking-tight text-balance desk:text-4xl desk:leading-[1.2] rtl:tracking-normal'>
              {title[0]} <span className='block text-foreground-muted'>{title[1]}</span>
            </h2>
          </div>
          {actions}
        </div>
        {layout !== 'bleed' && children}
      </div>
      {layout === 'bleed' && children}
    </section>
  )
}

//#endregion

//#region Grid

/**
 * The props of {@link Grid}.
 */
type GridProps = {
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
type TileProps = {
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
type CaptionProps = {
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
