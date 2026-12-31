'use client'

import { type ComponentProps, type FC, type ReactNode, createContext, useContext, useMemo } from 'react'
import { Badge } from './badge'
import { useRadius, useSize } from '../utils/theme'
import { tm, cva, type VariantProps } from '../utils/tw-merge'

//#region Component

/**
 * // core/ui/timeline.tsx
 * Figma source: → Timeline;
 *
 * Events in order, joined by a line.
 * It is a real `<ol>`, so screen readers say how many events there are. It passes its look down to every
 * {@link TimelineItem} inside.
 *
 * @param props The layout, the look, the texts, and every attribute of `<ol>`.
 * @returns The list.
 */
const Timeline: FC<Props> = ({ layout = 'stacked', variant, state, size, radius, labels, className, children, ...rest }) => {
  size = useSize(size)
  radius = useRadius(radius)
  const shared = useMemo(() => ({ layout, variant, state, size, radius, labels }), [layout, variant, state, size, radius, labels])
  return (
    <TimelineContext.Provider value={shared}>
      <ol data-slot='timeline' className={tm(root({ layout }), className)} {...rest}>
        {children}
      </ol>
    </TimelineContext.Provider>
  )
}
Timeline.displayName = 'Timeline'

/**
 * One event: its marker on the line, its title, its time and its details.
 * A `state` or `variant` set here wins over the timeline's.
 *
 * @param props The texts, the marker, where it stands in time, the look, and every attribute of `<li>`.
 * @returns The event.
 */
const TimelineItem: FC<ItemProps> = ({ title, time, dateTime, description, icon, marker, status = 'done', state, variant, className, children, ...rest }) => {
  const ctx = useContext(TimelineContext)
  if (process.env.NODE_ENV !== 'production' && !ctx) console.warn('[TimelineItem]: place it inside a <Timeline>.')
  const { layout, size, radius, labels } = ctx ?? {}
  state ??= ctx?.state ?? 'default'
  variant ??= ctx?.variant ?? 'filled'

  const split = layout === 'split'
  const upcoming = status === 'upcoming'
  const current = status === 'current'
  const when = time && (
    <Time dateTime={dateTime} className={split ? LEVEL : 'mt-0.5'}>
      {time}
    </Time>
  )

  return (
    <li data-slot='timeline-item' data-status={status} aria-current={current ? 'step' : undefined} className={tm(item({ size }), className)} {...rest}>
      {split && <div className='col-start-1 text-end'>{when}</div>}

      <div data-slot='timeline-rail' aria-hidden='true' className={tm('flex flex-col items-center gap-1', split ? 'col-start-2' : 'col-start-1')}>
        <span data-slot='timeline-marker' className='flex h-(--marker) min-w-(--marker) shrink-0 items-center justify-center'>
          {marker ??
            (icon ?
              <Badge
                prefix={icon}
                size={size}
                radius={radius}
                variant={upcoming ? 'outline' : variant}
                state={upcoming ? 'neutral' : state}
                className={tm(upcoming && 'text-foreground-muted', current && halo({ state }))}
              />
            : <span className={tm(dot({ state, size, radius }), upcoming && HOLLOW, current && halo({ state }))} />)}
        </span>
        <span data-slot='timeline-line' className='w-0 flex-1 border-s border-separator-tertiary' />
      </div>

      <div data-slot='timeline-content' className={tm('min-w-0', split ? 'col-start-3' : 'col-start-2')}>
        <p className={tm(LEVEL, 'font-medium first-letter:uppercase', upcoming ? 'text-foreground-muted' : 'text-foreground-primary')}>
          {title}
          {upcoming && <span className='sr-only'>, {{ ...LABELS, ...labels }.upcoming}</span>}
        </p>
        {!split && when}
        {description && <p className='mt-1 text-foreground-muted'>{description}</p>}
        {children && <div className='mt-3'>{children}</div>}
      </div>
    </li>
  )
}
TimelineItem.displayName = 'TimelineItem'

export { Timeline, TimelineItem }

//#endregion

//#region Types

/**
 * The look a timeline passes down to its events.
 */
type Look = Pick<ComponentProps<typeof Badge>, 'size' | 'radius'> & {
  /**
   * How the box around an icon is drawn; `filled` by default.
   * A marker without an icon is a dot, the same in each.
   */
  variant?: 'solid' | 'filled' | 'outline'
  /**
   * The marker's colour.
   */
  state?: VariantProps<typeof dot>['state']
}

/**
 * The timeline's props, and every attribute of `<ol>`.
 */
type Props = ComponentProps<'ol'> &
  Look & {
    /**
     * The time under each title, or in a column of its own before the line.
     */
    layout?: 'stacked' | 'split'
    /**
     * The words only screen readers hear; pass the ones to change, such as a translation.
     */
    labels?: Partial<typeof LABELS>
  }

/**
 * One event's props, and every attribute of `<li>`.
 */
type ItemProps = Omit<ComponentProps<'li'>, 'title'> &
  Pick<Look, 'variant' | 'state'> & {
    /**
     * What happened.
     */
    title: ReactNode
    /**
     * When it happened, as people read it: "2 hours ago", "14:05".
     */
    time?: ReactNode
    /**
     * The same moment for machines, such as `2026-12-30T14:05`.
     */
    dateTime?: string
    /**
     * A muted line or two of detail.
     */
    description?: ReactNode
    /**
     * An icon for the marker, in a box; a dot without one.
     */
    icon?: ReactNode
    /**
     * Drawn in place of the whole marker, such as an `Avatar`.
     */
    marker?: ReactNode
    /**
     * Where it stands in time.
     * `current` gets a halo, and `upcoming` is hollow and muted, with a dashed line leading to it.
     */
    status?: 'done' | 'current' | 'upcoming'
  }

//#endregion

//#region Constants

/**
 * The words only screen readers hear.
 */
const LABELS = {
  /**
   * Read after the title of an event that hasn't happened yet.
   */
  upcoming: 'upcoming',
}

//#endregion

//#region Context

/**
 * Carries the timeline's layout and look to its events.
 * It is `null` outside a timeline.
 */
const TimelineContext = createContext<(Look & Pick<Props, 'layout' | 'labels'>) | null>(null)

//#endregion

//#region Styles

/**
 * The columns, which every event shares through a subgrid.
 * The times are as wide as the longest one, so the line stays straight.
 */
const root = cva('m-0 grid w-full list-none p-0', {
  variants: {
    layout: {
      stacked: 'grid-cols-[auto_minmax(0,1fr)]',
      split: 'grid-cols-[auto_auto_minmax(0,1fr)]',
    },
  },
  defaultVariants: { layout: 'stacked' },
})

/**
 * One event's row.
 * `--marker` is the height of the icon's box, which is Badge's.
 */
const item = cva(
  [
    'col-span-full m-0 grid grid-cols-subgrid p-0',
    // the last event ends the line, and the line to an upcoming one is dashed; only its own parts, not a nested timeline's
    '[&:last-child>[data-slot=timeline-rail]>[data-slot=timeline-line]]:hidden [&:last-child>[data-slot=timeline-content]]:pb-0',
    '[&:has(+[data-status=upcoming])>[data-slot=timeline-rail]>[data-slot=timeline-line]]:border-dashed',
    // the space between events is part of the content, so the line runs through it
    '[&>[data-slot=timeline-rail]]:pb-1',
  ],
  {
    variants: {
      size: {
        sm: '[--marker:--spacing(5)] gap-x-2.5 text-sm [&>[data-slot=timeline-content]]:pb-4',
        md: '[--marker:--spacing(6)] gap-x-3 text-base [&>[data-slot=timeline-content]]:pb-6',
        lg: '[--marker:--spacing(7)] gap-x-3.5 text-base [&>[data-slot=timeline-content]]:pb-8',
      },
    },
    defaultVariants: { size: 'md' },
  }
)

/**
 * Pushes a text down so its first line is level with the middle of the marker.
 */
const LEVEL = 'pt-[calc((var(--marker)-1lh)/2)]'

/**
 * The marker without an icon, in the state colour.
 */
const dot = cva('block shrink-0', {
  variants: {
    state: {
      default: 'bg-eclipse dark:bg-snow',
      brand: 'bg-brand',
      error: 'bg-error',
      success: 'bg-success',
      warning: 'bg-warning',
      info: 'bg-info',
    },
    size: { sm: 'size-2', md: 'size-2.5', lg: 'size-3' },
    radius: { none: 'rounded-none', sm: 'rounded-xs', md: 'rounded-xs', lg: 'rounded-sm', rounded: 'rounded-full' },
  },
  defaultVariants: { state: 'default', size: 'md', radius: 'sm' },
})

/**
 * The dot of an event that hasn't happened yet.
 */
const HOLLOW = 'border border-foreground-muted bg-surface dark:bg-surface'

/**
 * The soft ring around the current event's marker, as around Slider's handle.
 */
const halo = cva('ring-4', {
  variants: {
    state: {
      default: 'ring-eclipse/15 dark:ring-snow/20',
      brand: 'ring-brand/20',
      error: 'ring-error/20',
      success: 'ring-success/20',
      warning: 'ring-warning/20',
      info: 'ring-info/20',
    },
  },
  defaultVariants: { state: 'default' },
})

//#endregion

//#region Helpers

/**
 * When the event happened.
 * A `<time>` needs a date machines can read, so without one it is a plain `<span>`.
 *
 * @param props The text, the date and the classes.
 * @returns The time.
 */
const Time = ({ dateTime, className, children }: Pick<ComponentProps<'time'>, 'dateTime' | 'className' | 'children'>) => {
  const look = tm('block text-sm text-foreground-muted tabular-nums', className)
  return dateTime ?
      <time dateTime={dateTime} className={look}>
        {children}
      </time>
    : <span className={look}>{children}</span>
}

//#endregion
