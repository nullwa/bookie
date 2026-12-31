'use client'

import { type ComponentProps, type ElementType, type FC, type ReactNode, Fragment, useEffect, useRef, useState } from 'react'
import { useSize } from '../utils/theme'
import { tm, cva, type VariantProps } from '../utils/tw-merge'

/**
 * // core/ui/breadcrumb.tsx
 * Figma source: → Breadcrumb;
 *
 * Shows where the current page sits in the site, with a link to each level above it.
 * Long trails collapse their middle into a "…" button; clicking it shows the hidden levels in place.
 *
 * Links are plain <a> elements by default. Pass `linkAs={Link}` (next/link or any router link)
 * to navigate without a full page load. This is a client component, so pass `linkAs` from
 * client code: a server component can't hand a component to it.
 */
const Breadcrumb: FC<Props> = ({ items, maxItems = 4, itemsBefore = 1, itemsAfter = 2, separator = 'chevron', 'linkAs': LinkTag = 'a', 'labels': labelsProp, size, className, 'aria-label': ariaLabel = 'Breadcrumb', ...rest }) => {
  // it has no `lg`: a `wide` theme draws it at `md`
  const themed = useSize(size)
  size = themed === 'lg' ? 'md' : themed
  const [expanded, setExpanded] = useState(false)
  const firstRevealed = useRef<HTMLElement>(null)
  const revealing = useRef(false)

  // collapse only when it hides at least two levels: hiding one saves no space
  const collapsible = items.length > maxItems && items.length - itemsBefore - itemsAfter >= 2
  const collapsed = collapsible && !expanded
  const isMiddle = (index: number) => collapsible && index >= itemsBefore && index < items.length - itemsAfter
  const hidden = items.filter((_, index) => isMiddle(index))

  // after "…" is clicked, focus moves to the first level that appeared, so keyboard users continue from there
  useEffect(() => {
    if (expanded && revealing.current) {
      revealing.current = false
      firstRevealed.current?.focus()
    }
  }, [expanded])

  const reveal = () => {
    revealing.current = true
    setExpanded(true)
  }

  return (
    <nav aria-label={ariaLabel} data-slot='breadcrumb' className={tm(root({ size }), className)} {...rest}>
      <ol className='flex min-w-0 flex-wrap items-center gap-1.5'>
        {items.map((item, index) => {
          // while collapsed, the middle levels are left out and "…" takes their place
          if (collapsed && isMiddle(index)) {
            return index === itemsBefore ?
                <Fragment key='more'>
                  <Separator separator={separator} />
                  <li className='flex items-center'>
                    <button type='button' onClick={reveal} aria-label={{ ...LABELS, ...labelsProp }.more(hidden.length)} title={hidden.map(titleOf).filter(Boolean).join(' / ') || undefined} className={MORE}>
                      <Ellipsis />
                    </button>
                  </li>
                </Fragment>
              : null
          }

          const current = index === items.length - 1
          // a level that was hidden fades and slides in once shown
          const revealed = expanded && isMiddle(index)
          const title = titleOf(item)
          const content = (
            <>
              {item.icon && <span className='shrink-0 [&_svg]:size-[1.15em]'>{item.icon}</span>}
              {/* text is cut with an ellipsis when long; an element keeps its own layout */}
              {typeof item.label === 'string' ?
                <span className='truncate'>{item.label}</span>
              : item.label}
            </>
          )

          return (
            <Fragment key={index}>
              {index > 0 && <Separator separator={separator} className={revealed ? REVEAL : undefined} />}
              <li className={tm('flex min-w-0 items-center', revealed && REVEAL)}>
                {current || !item.href ?
                  <span aria-current={current ? 'page' : undefined} title={title} className={tm(ITEM, current ? 'font-medium text-foreground-primary' : 'text-foreground-muted')}>
                    {content}
                  </span>
                : <LinkTag ref={revealed && index === itemsBefore ? firstRevealed : undefined} href={item.href} title={title} className={tm(ITEM, LINK)}>
                    {content}
                  </LinkTag>
                }
              </li>
            </Fragment>
          )
        })}
      </ol>
    </nav>
  )
}
Breadcrumb.displayName = 'Breadcrumb'
export { Breadcrumb }

// types
export type BreadcrumbItem = {
  /** text or any element: a badge, an avatar, a menu… */
  label: ReactNode
  /**
   * plain text for the hover title and the "…" button's list of hidden levels;
   * defaults to `label` when that is a string
   */
  title?: string
  /** where the level links to; the last item is the current page and never links */
  href?: string
  /** an icon before the label, such as a home icon on the first level */
  icon?: ReactNode
}

type Props = Omit<ComponentProps<'nav'>, 'children'> &
  VariantProps<typeof root> & {
    /** the levels, from the top of the site down to the current page */
    items: BreadcrumbItem[]
    /** the most levels shown before the middle collapses into "…" */
    maxItems?: number
    /** the words read out by screen readers; pass the ones to change, such as a translation */
    labels?: Partial<typeof LABELS>
    /** levels kept at the start when collapsed */
    itemsBefore?: number
    /** levels kept at the end when collapsed, the current page included */
    itemsAfter?: number
    /** what sits between levels: a chevron, a slash, or your own element */
    separator?: 'chevron' | 'slash' | ReactNode
    /** the element or component used for links, e.g. `Link` from next/link; `a` by default */
    linkAs?: ElementType
  }

// consts
/** the words read out by screen readers, in English */
const LABELS = { more: (count: number) => `Show ${count} more ${count === 1 ? 'level' : 'levels'}` }

// functions
/** the plain-text name of a level, for `title` attributes */
const titleOf = (item: BreadcrumbItem) => item.title ?? (typeof item.label === 'string' ? item.label : undefined)

const Separator = ({ separator, className }: { separator: Props['separator']; className?: string }) => (
  <li role='presentation' aria-hidden='true' className={tm('flex shrink-0 items-center text-foreground-muted/70 [&_svg]:size-[1em]', className)}>
    {separator === 'chevron' ?
      <svg viewBox='0 0 16 16' fill='none' className='rtl:-scale-x-100'>
        <path d='m6 3.5 4.5 4.5L6 12.5' stroke='currentColor' strokeWidth='1.5' strokeLinecap='round' strokeLinejoin='round' />
      </svg>
    : separator === 'slash' ?
      <span className='select-none'>/</span>
    : separator}
  </li>
)

const Ellipsis = () => (
  <svg viewBox='0 0 16 16' fill='currentColor' aria-hidden='true' className='size-[1.15em]'>
    <circle cx='3.5' cy='8' r='1.25' />
    <circle cx='8' cy='8' r='1.25' />
    <circle cx='12.5' cy='8' r='1.25' />
  </svg>
)

// styles
const FOCUS = 'outline-hidden focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-foreground-primary'

/** a level: long labels are cut with an ellipsis, and the full label shows on hover */
const ITEM = 'flex min-w-0 max-w-48 items-center gap-1.5'

/** 150ms in on hover, 120ms out; no underline, the colour step marks the link */
const LINK = tm('text-foreground-muted no-underline transition-colors duration-120 hover:text-foreground-primary hover:duration-150', FOCUS)

/** the "…" button */
const MORE = tm('flex h-[1.5em] items-center px-1 text-foreground-muted cursor-pointer', 'transition-[color,background-color] duration-120 hover:bg-surface-secondary hover:text-foreground-primary hover:duration-150', 'motion-safe:active:scale-[0.96]', FOCUS)

/** a revealed level fades in and slides 4px from the left over 200ms; with reduced motion it only fades */
const REVEAL = 'transition-[opacity,translate] duration-200 ease-out starting:opacity-0 [--nudge:-0.25rem] rtl:[--nudge:0.25rem] motion-safe:starting:translate-x-(--nudge)'

const root = cva('min-w-0', {
  variants: {
    size: {
      sm: 'text-sm',
      md: 'text-base',
    },
  },
  defaultVariants: { size: 'md' },
})
