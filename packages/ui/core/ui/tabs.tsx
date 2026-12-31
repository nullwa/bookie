'use client'

import { Children, type ComponentProps, type FC, type KeyboardEvent, type ReactElement, type ReactNode, isValidElement, useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { useRadius, useSize } from '../utils/theme'
import { tm, cva, type VariantProps } from '../utils/tw-merge'

/**
 * What the development warnings read. Bundlers fill it in, and projects without Node's types don't know it.
 */
declare const process: { env: { NODE_ENV?: string } }

/**
 * // core/ui/tabs.tsx
 * Figma source: → Tabs;
 *
 * Tabs switch between views of the same thing, one at a time.
 * Tabs reads its <Tab> children: each one gives a tab its label and holds the panel shown when it is chosen.
 *
 * The tabs are a real tablist: one Tab stop for the whole row, the arrow keys to move along it,
 * Home and End to jump. An indicator slides from the old tab to the new one.
 */
const Tabs: FC<Props> = ({ value, defaultValue, onValueChange, activation = 'auto', orientation = 'horizontal', variant, state, size, radius, fullWidth, children, className, listClassName, 'aria-label': ariaLabel, ...rest }) => {
  size = useSize(size)
  radius = useRadius(radius)
  const id = useId()
  const tabs = Children.toArray(children).filter((c): c is ReactElement<TabProps> => isValidElement(c) && (c.props as TabProps).value !== undefined)
  if (process.env.NODE_ENV !== 'production' && tabs.length !== Children.count(children)) console.warn('[Tabs]: put only <Tab value="…"> elements directly inside <Tabs>.')

  const firstEnabled = tabs.find((t) => !t.props.disabled)?.props.value
  const controlled = value !== undefined
  const [own, setOwn] = useState<string | undefined>(defaultValue ?? firstEnabled)
  const current = controlled ? value : own

  const select = (next: string) => {
    if (next === current) return
    if (!controlled) setOwn(next)
    onValueChange?.(next)
  }

  const vertical = orientation === 'vertical'
  const tabId = (v: string) => `${id}-tab-${v}`
  const panelId = (v: string) => `${id}-panel-${v}`

  // ─── keyboard: roving focus along the row ─────────────────────────────────
  const list = useRef<HTMLDivElement>(null)
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    // in right-to-left text the next tab is on the left
    const rtl = getComputedStyle(e.currentTarget).direction === 'rtl'
    const [prev, next] =
      vertical ? ['ArrowUp', 'ArrowDown']
      : rtl ? ['ArrowRight', 'ArrowLeft']
      : ['ArrowLeft', 'ArrowRight']
    if (![prev, next, 'Home', 'End', 'Enter', ' '].includes(e.key)) return
    const buttons = [...(list.current?.querySelectorAll<HTMLButtonElement>('[role=tab]:not(:disabled)') ?? [])]
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement)
    if (at === -1) return
    e.preventDefault()
    if (e.key === 'Enter' || e.key === ' ') return select(buttons[at].dataset.value!)
    const to =
      e.key === 'Home' ? 0
      : e.key === 'End' ? buttons.length - 1
      : (at + (e.key === next ? 1 : -1) + buttons.length) % buttons.length
    buttons[to].focus()
    // automatic activation shows the panel as focus arrives; manual waits for Enter or Space
    if (activation === 'auto') select(buttons[to].dataset.value!)
  }

  // ─── the indicator: measured from the chosen tab, then slid there ───────────
  const scroller = useRef<HTMLDivElement>(null)
  const indicator = useRef<HTMLSpanElement>(null)
  const chosen = useRef(current)
  chosen.current = current
  const [ready, setReady] = useState(false)

  // reads the chosen tab from a ref, so it stays the same function and the observer below is made once
  const measure = useCallback(() => {
    const bar = indicator.current
    const v = chosen.current
    const tab = v ? list.current?.querySelector<HTMLElement>(`[data-value="${CSS.escape(v)}"]`) : null
    if (!bar) return null
    if (!tab) {
      bar.style.opacity = '0'
      return null
    }
    bar.style.opacity = '1'
    bar.style.setProperty('--x', `${tab.offsetLeft}px`)
    bar.style.setProperty('--y', `${tab.offsetTop}px`)
    bar.style.setProperty('--w', `${tab.offsetWidth}px`)
    bar.style.setProperty('--h', `${tab.offsetHeight}px`)
    return tab
  }, [])

  useLayoutEffect(() => {
    const tab = measure()
    // an overflowing row scrolls itself, and only itself, to show the chosen tab (never the page)
    const row = scroller.current
    if (!tab || !row || vertical) return
    const left = tab.offsetLeft - 8
    const right = tab.offsetLeft + tab.offsetWidth + 8
    // in right-to-left text `scrollLeft` is 0 at the right end and runs negative
    const base = getComputedStyle(row).direction === 'rtl' ? row.scrollWidth - row.clientWidth : 0
    const shown = row.scrollLeft + base
    const to =
      left < shown ? left
      : right > shown + row.clientWidth ? right - row.clientWidth
      : null
    if (to !== null) row.scrollTo({ left: to - base, behavior: ready && !window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'instant' })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current, measure, vertical])

  // the first placement doesn't slide in from the corner; later ones do
  useEffect(() => {
    const frame = requestAnimationFrame(() => setReady(true))
    return () => cancelAnimationFrame(frame)
  }, [])

  // labels can change width (fonts loading, a count updating): measure again
  useEffect(() => {
    const el = list.current
    if (!el) return
    const observer = new ResizeObserver(() => measure())
    observer.observe(el)
    for (const child of el.children) observer.observe(child)
    return () => observer.disconnect()
  }, [measure, tabs.length])

  return (
    <div data-slot='tabs' data-orientation={orientation} className={tm('flex', vertical ? 'flex-row gap-6' : 'flex-col gap-4', className)} {...rest}>
      <div ref={scroller} className={tm(scrollerStyle({ variant, orientation, fullWidth: !!fullWidth }))}>
        <div ref={list} role='tablist' aria-orientation={orientation} aria-label={ariaLabel} onKeyDown={onKeyDown} className={tm(listStyle({ variant, orientation, radius, fullWidth: !!fullWidth }), listClassName)}>
          <span ref={indicator} aria-hidden='true' data-ready={ready || undefined} className={tm(indicatorStyle({ variant, state, orientation, radius }))} />
          {tabs.map(({ props: t }) => {
            const selected = t.value === current
            return (
              <button
                key={t.value}
                type='button'
                role='tab'
                id={tabId(t.value)}
                data-value={t.value}
                data-selected={selected || undefined}
                aria-selected={selected}
                aria-controls={panelId(t.value)}
                tabIndex={selected || (!current && t.value === firstEnabled) ? 0 : -1}
                disabled={t.disabled}
                onClick={() => select(t.value)}
                className={tm(tabStyle({ variant, state, size, radius, fullWidth: !!fullWidth, orientation }))}>
                {t.prefix && <span className='flex shrink-0 items-center'>{t.prefix}</span>}
                <span className='truncate first-letter:uppercase'>{t.label}</span>
                {t.suffix !== undefined && <span className='flex shrink-0 items-center'>{t.suffix}</span>}
              </button>
            )
          })}
        </div>
      </div>

      {tabs.map(({ props: t }) => {
        const selected = t.value === current
        // a panel with nothing in it (a tab used only for filtering) renders nothing
        if (t.children === undefined || t.children === null) return null
        return (
          <div
            key={t.value}
            role='tabpanel'
            id={panelId(t.value)}
            aria-labelledby={tabId(t.value)}
            hidden={!selected}
            // focusable, so a panel with no links or fields can still be reached and read
            tabIndex={0}
            className={tm(
              'min-w-0 flex-1 rounded-xs outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid focus-visible:outline-foreground-primary',
              // the new panel fades in over 150ms; the old one leaves at once (a transition only on the shown panel, so `hidden` isn't held back)
              'motion-safe:not-[[hidden]]:transition-opacity motion-safe:not-[[hidden]]:duration-150 motion-safe:starting:opacity-0',
              t.className
            )}>
            {t.children}
          </div>
        )
      })}
    </div>
  )
}
Tabs.displayName = 'Tabs'

/** One tab and its panel. Read by Tabs: it renders nothing on its own. */
const Tab: FC<TabProps> = () => null
Tab.displayName = 'Tab'

export { Tabs, Tab }

// types
type Look = VariantProps<typeof indicatorStyle> & VariantProps<typeof tabStyle>

type Props = Omit<ComponentProps<'div'>, 'defaultValue' | 'onChange'> &
  Pick<Look, 'variant' | 'state' | 'size' | 'radius'> & {
    /** the chosen tab, when you control it */
    'value'?: string
    /** the tab chosen at first; the first enabled tab when left out */
    'defaultValue'?: string
    'onValueChange'?: (value: string) => void
    /** `auto`: the arrow keys show each panel as they reach its tab; `manual`: Enter or Space shows it */
    'activation'?: 'auto' | 'manual'
    'orientation'?: 'horizontal' | 'vertical'
    /** the tabs share the row's width equally */
    'fullWidth'?: boolean
    /** names the row of tabs for screen readers: "Account settings" */
    'aria-label'?: string
    /** classes for the row of tabs */
    'listClassName'?: string
    'children': ReactNode
  }

type TabProps = {
  /** names the tab for `value` and `defaultValue` */
  value: string
  /** the tab's text, or any element */
  label: ReactNode
  /** an icon before the label */
  prefix?: ReactNode
  /** after the label: a count, a badge */
  suffix?: ReactNode
  disabled?: boolean
  /** classes for the panel */
  className?: string
  /** the panel shown when this tab is chosen */
  children?: ReactNode
}

// styles
/** a horizontal row scrolls sideways when it doesn't fit, with no scrollbar */
const scrollerStyle = cva('relative min-w-0', {
  variants: {
    variant: { underline: null, segment: null, pill: null },
    orientation: {
      horizontal: 'overflow-x-auto overscroll-x-contain scrollbar-none [&::-webkit-scrollbar]:hidden',
      vertical: 'shrink-0',
    },
    fullWidth: { true: 'w-full', false: null },
  },
  compoundVariants: [
    // the underline's base line runs the full width, under the scroller
    { variant: 'underline', orientation: 'horizontal', class: 'shadow-[inset_0_-1px_0_var(--color-separator)]' },
    { variant: 'underline', orientation: 'vertical', class: 'shadow-[inset_-1px_0_0_var(--color-separator)] rtl:shadow-[inset_1px_0_0_var(--color-separator)]' },
  ],
  defaultVariants: { variant: 'underline', orientation: 'horizontal', fullWidth: false },
})

const listStyle = cva('relative isolate flex', {
  variants: {
    variant: {
      underline: null,
      // the tabs sit in a tray, like a segmented control
      segment: 'bg-surface-secondary p-0.5',
      pill: 'gap-1',
    },
    orientation: { horizontal: 'w-max min-w-full', vertical: 'flex-col' },
    radius: { none: null, sm: null, md: null, lg: null, rounded: null },
    fullWidth: { true: null, false: null },
  },
  compoundVariants: [
    { variant: 'segment', orientation: 'horizontal', fullWidth: false, class: 'min-w-0' },
    { variant: 'segment', radius: 'none', class: 'rounded-none' },
    { variant: 'segment', radius: 'sm', class: 'rounded-md' },
    { variant: 'segment', radius: 'md', class: 'rounded-lg' },
    { variant: 'segment', radius: 'lg', class: 'rounded-xl' },
    { variant: 'segment', radius: 'rounded', class: 'rounded-full' },
  ],
  defaultVariants: { variant: 'underline', orientation: 'horizontal', radius: 'sm', fullWidth: false },
})

const indicatorStyle = cva(
  [
    'pointer-events-none absolute top-0 left-0 -z-10 opacity-0',
    // slides and resizes between tabs in 200ms; the first placement is instant
    'data-ready:motion-safe:transition-[translate,width,height] data-ready:motion-safe:duration-200 data-ready:motion-safe:ease-out',
  ],
  {
    variants: {
      variant: {
        underline: null,
        segment: 'translate-x-(--x) translate-y-(--y) h-(--h) w-(--w) bg-surface shadow-xs dark:bg-surface-tertiary',
        pill: 'translate-x-(--x) translate-y-(--y) h-(--h) w-(--w)',
      },
      state: { default: null, brand: null, info: null, success: null, warning: null, error: null },
      orientation: { horizontal: null, vertical: null },
      radius: { none: 'rounded-none', sm: 'rounded-sm', md: 'rounded-md', lg: 'rounded-lg', rounded: 'rounded-full' },
    },
    compoundVariants: [
      // the underline is a 2px bar along the tab's bottom (or its end, standing up)
      { variant: 'underline', orientation: 'horizontal', class: 'top-auto bottom-0 h-0.5 w-(--w) translate-x-(--x) rounded-none' },
      { variant: 'underline', orientation: 'vertical', class: 'right-0 left-auto rtl:right-auto rtl:left-0 h-(--h) w-0.5 translate-y-(--y) rounded-none' },

      // ─── colour: the underline and the pill take the state colour ────────────
      { variant: ['underline', 'pill'], state: 'default', class: 'bg-eclipse dark:bg-snow' },
      { variant: ['underline', 'pill'], state: 'brand', class: 'bg-brand' },
      { variant: ['underline', 'pill'], state: 'info', class: 'bg-info' },
      { variant: ['underline', 'pill'], state: 'success', class: 'bg-success' },
      { variant: ['underline', 'pill'], state: 'warning', class: 'bg-warning' },
      { variant: ['underline', 'pill'], state: 'error', class: 'bg-error' },
    ],
    defaultVariants: { variant: 'underline', state: 'default', orientation: 'horizontal', radius: 'sm' },
  }
)

const tabStyle = cva(
  [
    'relative flex shrink-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap font-medium select-none [&_svg]:shrink-0',
    'text-foreground-muted transition-[color,background-color] duration-120 hover:duration-150',
    'disabled:cursor-not-allowed disabled:opacity-50',
    // focus: the 2px ring of every control, drawn inside so the row's edge doesn't cut it
    'outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-solid focus-visible:outline-foreground-primary',
  ],
  {
    variants: {
      variant: {
        underline: 'hover:not-disabled:text-foreground-primary data-selected:text-foreground-primary',
        segment: 'hover:not-disabled:text-foreground-primary data-selected:text-foreground-primary',
        // hover tints only the tabs not chosen: the chosen pill keeps the text colour of its fill
        pill: 'hover:not-disabled:not-data-selected:bg-surface-secondary hover:not-disabled:not-data-selected:text-foreground-primary',
      },
      state: { default: null, brand: null, info: null, success: null, warning: null, error: null },
      size: {
        sm: 'h-7 px-2.5 text-sm [&_svg]:size-3.5',
        md: 'h-8 px-3 text-base [&_svg]:size-4',
        lg: 'h-9 px-4 text-base [&_svg]:size-4.5',
      },
      radius: { none: 'rounded-none', sm: 'rounded-sm', md: 'rounded-md', lg: 'rounded-lg', rounded: 'rounded-full' },
      fullWidth: { true: 'flex-1', false: null },
      orientation: { horizontal: null, vertical: 'justify-start' },
    },
    compoundVariants: [
      // an underline tab is flat; its underline sits below the text, so it gets a little more height
      { variant: 'underline', class: 'rounded-none' },
      { variant: 'underline', size: 'sm', class: 'h-8' },
      { variant: 'underline', size: 'md', class: 'h-9' },
      { variant: 'underline', size: 'lg', class: 'h-10' },
      { variant: 'underline', orientation: 'vertical', class: 'pe-4' },
      // a tab in the tray is one step shorter, so the tray keeps the size's height
      { variant: 'segment', size: 'sm', class: 'h-6' },
      { variant: 'segment', size: 'md', class: 'h-7' },
      { variant: 'segment', size: 'lg', class: 'h-8' },

      // ─── a chosen pill reads on its fill ─────────────────────────────────────
      { variant: 'pill', state: 'default', class: 'data-selected:text-snow dark:data-selected:text-eclipse' },
      { variant: 'pill', state: 'brand', class: 'data-selected:text-brand-foreground' },
      { variant: 'pill', state: 'info', class: 'data-selected:text-info-foreground' },
      { variant: 'pill', state: 'success', class: 'data-selected:text-success-foreground' },
      { variant: 'pill', state: 'warning', class: 'data-selected:text-warning-foreground' },
      { variant: 'pill', state: 'error', class: 'data-selected:text-error-foreground' },
    ],
    defaultVariants: { variant: 'underline', state: 'default', size: 'md', radius: 'sm', fullWidth: false, orientation: 'horizontal' },
  }
)
