import { Badge } from '@bookie/ui/badge'
import type { ReactNode } from 'react'
import { Icon, type IconName } from './icon'

//#region Title

/**
 * The opening of a section: a small badge, then a title in two lines, the second one grey.
 *
 * @param props - The title's props
 * @param props.icon - The icon of the badge
 * @param props.badge - The text of the badge
 * @param props.title - The two lines
 * @returns The badge and the title
 */
export function SectionTitle({ icon, badge, title }: { icon: IconName; badge: string; title: string[] }) {
  return (
    <>
      <SectionBadge icon={icon} label={badge} />
      <h2 className='mt-3 mb-6 max-w-[1000px] text-3xl leading-[1.2] tracking-[-0.025em] text-balance desk:text-4xl desk:leading-[1.2] rtl:tracking-normal'>
        {title[0]} <span className='block text-foreground-muted'>{title[1]}</span>
      </h2>
    </>
  )
}

/**
 * The small badge above a title.
 *
 * @param props - The badge's props
 * @param props.icon - Its icon
 * @param props.label - Its text
 * @param props.className - More classes
 * @returns The badge
 */
export function SectionBadge({ icon, label, className = '' }: { icon: IconName; label: string; className?: string }) {
  return <Badge state='brand' variant='filled' size='lg' radius='sm' label={label} prefix={<Icon name={icon} />} className={`flex ${className}`} />
}

//#endregion

//#region Grid

/**
 * A framed grid of 12 columns, with a line between its tiles.
 *
 * @param props - The grid's props
 * @param props.children - Its {@link Tile}s
 * @returns The grid
 */
export function Grid({ children }: { children: ReactNode }) {
  return <div className='grid grid-cols-12 gap-px overflow-hidden rounded-xl border border-separator bg-separator'>{children}</div>
}

/**
 * A tile of a {@link Grid}. On phones it takes the whole width, or half of it for the smallest.
 *
 * @param props - The tile's props
 * @param props.span - How many of the 12 columns it takes on a desktop
 * @param props.className - More classes
 * @param props.children - Its content
 * @returns The tile
 */
export function Tile({ span, className = 'bg-white dark:bg-eclipse', children }: { span: keyof typeof SPANS; className?: string; children: ReactNode }) {
  return <div className={`flex min-w-0 flex-col ${SPANS[span]} ${className}`}>{children}</div>
}

/**
 * The words of a tile: a short title that runs into its text.
 *
 * @param props - The caption's props
 * @param props.title - The title
 * @param props.text - The text
 * @returns The caption
 */
export function Caption({ title, text }: { title: string; text: string }) {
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
