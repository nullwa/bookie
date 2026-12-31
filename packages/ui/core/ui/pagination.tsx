'use client'

import { type ComponentProps, type FC, type MouseEvent, type ReactNode, useState } from 'react'
import { useRadius, useSize } from '../utils/theme'
import { cva, tm, type VariantProps } from '../utils/tw-merge'

/**
 * // core/ui/pagination.tsx
 * Figma source: → Pagination;
 *
 * Moves through a list split into pages: previous and next, the first and last page, and the
 * pages around the current one, with "…" for the pages in between. Its width stays the same on
 * every page, so the buttons don't move under the pointer while paging.
 *
 * With `href` each page is a link (`'?page={page}'`, or a function), for pages the server renders;
 * without it each page is a button, and `onPageChange` hears the new page.
 */
const Pagination: FC<Props> = ({ count, 'page': pageProp, defaultPage = 1, onPageChange, siblings = 1, boundaries = 1, href, 'labels': labelsProp, variant, size, radius, className, 'aria-label': ariaLabel, ...rest }) => {
  size = useSize(size)
  radius = useRadius(radius)
  const t = { ...LABELS, ...labelsProp }
  const [pageState, setPageState] = useState(defaultPage)
  const total = Math.max(1, Math.floor(count))
  const page = clamp(Math.round(pageProp ?? pageState), 1, total)

  const go = (next: number) => (e: MouseEvent) => {
    if (next === page || next < 1 || next > total) return e.preventDefault()
    if (pageProp === undefined) setPageState(next)
    onPageChange?.(next)
  }
  const link = (to: number) =>
    href === undefined ? undefined
    : typeof href === 'function' ? href(to)
    : href.replaceAll('{page}', String(to))

  // a plain function, not a component: a component made in render would remount every page, losing focus
  const pageItem = ({ to, current, disabled, label, children, edge }: ItemProps) => {
    const common = {
      'aria-label': label,
      'aria-current': current ? ('page' as const) : undefined,
      'data-current': current || undefined,
      'data-edge': edge || undefined,
      'onClick': go(to),
      'className': item({ variant, size, radius }),
    }
    if (href !== undefined && !disabled) {
      return (
        // the current page keeps its address: it is still a link, and a click on it does nothing
        <a href={link(to)} {...common}>
          {children}
        </a>
      )
    }
    return (
      <button type='button' disabled={disabled} {...common}>
        {children}
      </button>
    )
  }

  return (
    <nav data-slot='pagination' aria-label={ariaLabel ?? t.pagination} className={tm('flex', className)} {...rest}>
      <ul className='m-0 flex list-none items-center gap-1 p-0'>
        <li className='m-0'>
          {pageItem({
            to: page - 1,
            disabled: page === 1,
            label: t.previous,
            edge: true,
            children: (
              <>
                <Chevron className='rtl:-scale-x-100' />
                <span className='max-sm:sr-only'>{t.previousShort}</span>
              </>
            ),
          })}
        </li>
        {range(page, total, siblings, boundaries).map((n, i) => (
          <li key={n === GAP ? `gap-${i}` : n} className='m-0'>
            {n === GAP ?
              <span aria-hidden='true' className={tm(item({ variant: 'ghost', size, radius }), 'pointer-events-none text-foreground-muted')}>
                …
              </span>
            : pageItem({ to: n, current: n === page, label: t.page(n), children: n })}
          </li>
        ))}
        <li className='m-0'>
          {pageItem({
            to: page + 1,
            disabled: page === total,
            label: t.next,
            edge: true,
            children: (
              <>
                <span className='max-sm:sr-only'>{t.nextShort}</span>
                <Chevron className='rotate-180 rtl:rotate-0' />
              </>
            ),
          })}
        </li>
      </ul>
    </nav>
  )
}
Pagination.displayName = 'Pagination'
export { Pagination }

// types
type Props = Omit<ComponentProps<'nav'>, 'children'> &
  VariantProps<typeof item> & {
    /** how many pages there are */
    count: number
    /** the current page, from 1; set it to control the component */
    page?: number
    /** the first page shown when `page` is not set */
    defaultPage?: number
    /** called with the page that was picked */
    onPageChange?: (page: number) => void
    /** pages shown on each side of the current one */
    siblings?: number
    /** pages always shown at the start and the end */
    boundaries?: number
    /** makes each page a link: a pattern with `{page}` in it, or a function of the page */
    href?: string | ((page: number) => string)
    /** the words it uses, for other languages */
    labels?: Partial<typeof LABELS>
  }

type ItemProps = { to: number; current?: boolean; disabled?: boolean; label: string; edge?: boolean; children: ReactNode }

// consts
const GAP = 0
const LABELS = {
  pagination: 'Pagination',
  previous: 'Previous page',
  next: 'Next page',
  previousShort: 'Previous',
  nextShort: 'Next',
  page: (page: number) => `Page ${page}`,
}

// functions
const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max)

/**
 * The pages to show, with GAP for "…". Always the same number of slots once there are enough pages,
 * so the row keeps its width; a gap that would hide one page shows that page instead.
 */
function range(page: number, total: number, siblings: number, boundaries: number) {
  const slots = boundaries * 2 + siblings * 2 + 3
  if (total <= slots) return Array.from({ length: total }, (_, i) => i + 1)
  const start = Array.from({ length: boundaries }, (_, i) => i + 1)
  const end = Array.from({ length: boundaries }, (_, i) => total - boundaries + 1 + i)
  // the middle run: 2 * siblings + 1 pages, slid so it never meets the ends without a gap
  const middle = siblings * 2 + 1
  const from = clamp(page - siblings, boundaries + 2, total - boundaries - middle)
  const run = Array.from({ length: middle }, (_, i) => from + i)
  // next to an end, the gap on that side is one page: show it, and the far gap takes the slot
  const left = from === boundaries + 2 ? [boundaries + 1] : [GAP]
  const right = from + middle === total - boundaries ? [total - boundaries] : [GAP]
  return [...start, ...left, ...run, ...right, ...end]
}

const Chevron = ({ className }: { className?: string }) => (
  <svg viewBox='0 0 16 16' fill='none' stroke='currentColor' strokeWidth='1.5' strokeLinecap='round' strokeLinejoin='round' aria-hidden='true' className={tm('size-4 shrink-0', className)}>
    <path d='M10 3.5L5.5 8l4.5 4.5' />
  </svg>
)

// styles
/** the pages: neutral, with the current page in the solid default colour */
const item = cva(
  [
    'inline-flex shrink-0 cursor-pointer items-center justify-center gap-1 border tabular-nums whitespace-nowrap no-underline select-none text-foreground-primary',
    'transition-[color,background-color,border-color] duration-120 hover:duration-150',
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-eclipse dark:focus-visible:outline-snow',
    'disabled:cursor-not-allowed disabled:opacity-50',
    'data-current:cursor-default data-current:border-eclipse data-current:bg-eclipse data-current:text-snow dark:data-current:border-snow dark:data-current:bg-snow dark:data-current:text-eclipse',
  ],
  {
    variants: {
      variant: {
        ghost: 'border-transparent bg-transparent not-disabled:not-data-current:hover:bg-surface-secondary',
        outline: 'border-border bg-surface not-disabled:not-data-current:hover:bg-surface-secondary',
      },
      size: {
        sm: 'h-7 min-w-7 px-1.5 text-sm data-edge:px-2 [&_svg]:size-3.5',
        md: 'h-8 min-w-8 px-2 text-base data-edge:px-2.5',
        lg: 'h-9 min-w-9 px-2.5 text-base data-edge:px-3',
      },
      radius: { none: 'rounded-none', sm: 'rounded-sm', md: 'rounded-md', lg: 'rounded-lg', rounded: 'rounded-full' },
    },
    defaultVariants: { variant: 'ghost', size: 'md', radius: 'sm' },
  }
)
