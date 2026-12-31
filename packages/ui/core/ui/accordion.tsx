'use client'

import { type ComponentProps, type FC, type KeyboardEvent, type ReactNode, createContext, useCallback, useContext, useId, useMemo, useState } from 'react'
import { useRadius, useSize } from '../utils/theme'
import { tm, cva, type VariantProps } from '../utils/tw-merge'

/**
 * What the development warnings read. Bundlers fill it in, and projects without Node's types don't know it.
 */
declare const process: { env: { NODE_ENV?: string } }

/**
 * // core/ui/accordion.tsx
 * Figma source: → Accordion;
 *
 * An accordion is a stack of headings that each show or hide a section of content.
 * Accordion holds which items are open and passes its look down; each AccordionItem is one heading and its panel.
 *
 * Each heading is a real <button> inside an <h3>, with aria-expanded and aria-controls, so the keyboard
 * and screen readers work as they expect. A closed panel is `inert`: nothing in it can be focused.
 */
const Accordion: FC<Props> = ({ type = 'single', value, defaultValue, onValueChange, collapsible = true, variant, size, radius, placement, indicator, headingLevel = 3, className, children, onKeyDown, ...rest }) => {
  size = useSize(size)
  radius = useRadius(radius, 'lg')
  // one list of open values for both types: a single accordion just never holds more than one
  const controlled = value !== undefined
  const [own, setOwn] = useState<string[]>(() => toList(defaultValue))
  const open = controlled ? toList(value) : own

  const toggle = useCallback(
    (item: string) => {
      const isOpen = open.includes(item)
      let next: string[]
      if (type === 'multiple') next = isOpen ? open.filter((v) => v !== item) : [...open, item]
      else if (isOpen) {
        // a single accordion that isn't collapsible always keeps one item open
        if (!collapsible) return
        next = []
      } else next = [item]

      if (!controlled) setOwn(next)
      // the callback gets the same shape as `value`: a list for multiple, one value (or null) for single
      if (type === 'multiple') (onValueChange as ((v: string[]) => void) | undefined)?.(next)
      else (onValueChange as ((v: string | null) => void) | undefined)?.(next[0] ?? null)
    },
    [open, type, collapsible, controlled, onValueChange]
  )

  const shared = useMemo(() => ({ open, toggle, locked: type === 'single' && !collapsible, variant, size, radius, placement, indicator, headingLevel }), [open, toggle, type, collapsible, variant, size, radius, placement, indicator, headingLevel])

  // ↑ ↓ Home End move between headings (Tab still works too); headings of a nested accordion are skipped
  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    onKeyDown?.(e)
    const keys = ['ArrowDown', 'ArrowUp', 'Home', 'End']
    if (e.defaultPrevented || !keys.includes(e.key)) return
    const root = e.currentTarget
    const target = e.target as HTMLElement
    if (target.dataset.slot !== 'accordion-trigger' || target.closest('[data-slot=accordion]') !== root) return
    const triggers = [...root.querySelectorAll<HTMLButtonElement>('[data-slot=accordion-trigger]:not(:disabled)')].filter((t) => t.closest('[data-slot=accordion]') === root)
    const at = triggers.indexOf(target as HTMLButtonElement)
    const next =
      e.key === 'Home' ? 0
      : e.key === 'End' ? triggers.length - 1
      : (at + (e.key === 'ArrowDown' ? 1 : -1) + triggers.length) % triggers.length
    e.preventDefault()
    triggers[next]?.focus()
  }

  return (
    <AccordionContext.Provider value={shared}>
      <div data-slot='accordion' className={tm(root({ variant, radius }), className)} onKeyDown={handleKeyDown} {...rest}>
        {children}
      </div>
    </AccordionContext.Provider>
  )
}
Accordion.displayName = 'Accordion'

const AccordionItem: FC<ItemProps> = ({ value, title, description, prefix, disabled, className, children, ...rest }) => {
  const ctx = useContext(AccordionContext)
  if (process.env.NODE_ENV !== 'production' && !ctx) console.warn('[AccordionItem]: place it inside an <Accordion>.')
  const { open = [], toggle, locked, variant, size, radius, placement, indicator, headingLevel = 3 } = ctx ?? {}

  const autoId = useId()
  const key = value ?? autoId
  const isOpen = open.includes(key)
  const triggerId = `${autoId}-trigger`
  const panelId = `${autoId}-panel`
  const Heading = `h${headingLevel}` as const

  return (
    <div data-slot='accordion-item' data-open={isOpen || undefined} data-disabled={disabled || undefined} className={tm(item({ variant, radius }), className)} {...rest}>
      <Heading className='m-0 flex'>
        <button
          type='button'
          id={triggerId}
          data-slot='accordion-trigger'
          aria-expanded={isOpen}
          aria-controls={panelId}
          // the open item of a single accordion that can't collapse: announced as not clickable
          aria-disabled={(locked && isOpen) || undefined}
          disabled={disabled}
          onClick={() => toggle?.(key)}
          className={trigger({ variant, size, placement })}>
          {prefix && <span className='flex h-lh shrink-0 items-center text-foreground-muted'>{prefix}</span>}
          <span className='flex min-w-0 flex-1 flex-col gap-0.5'>
            <span className='font-medium text-foreground-primary first-letter:uppercase'>{title}</span>
            {description && <span className='text-sm font-normal text-foreground-muted'>{description}</span>}
          </span>
          <span className='flex h-lh shrink-0 items-center text-foreground-muted transition-colors duration-120 group-hover/trigger:text-foreground-primary'>
            {indicator === 'plus' ?
              <Plus />
            : <Chevron />}
          </span>
        </button>
      </Heading>

      {/* rows 0fr → 1fr animates to the content's own height; `inert` keeps a closed panel out of Tab and find */}
      <div
        id={panelId}
        role='region'
        aria-labelledby={triggerId}
        inert={!isOpen}
        className={tm(
          'grid grid-rows-[0fr] opacity-0 group-data-open/item:grid-rows-[1fr] group-data-open/item:opacity-100',
          // opening 220ms, closing 160ms; the fade follows the height
          'motion-safe:transition-[grid-template-rows,opacity] motion-safe:duration-160 motion-safe:ease-in motion-safe:group-data-open/item:duration-220 motion-safe:group-data-open/item:ease-out'
        )}>
        <div className='min-h-0 overflow-hidden'>
          <div className={tm(panel({ variant, size, indent: placement === 'start' || !!prefix }))}>{children}</div>
        </div>
      </div>
    </div>
  )
}
AccordionItem.displayName = 'AccordionItem'

export { Accordion, AccordionItem }

// types
type Look = Pick<VariantProps<typeof root>, 'variant' | 'radius'> & Pick<VariantProps<typeof trigger>, 'size' | 'placement'>

type Props = Omit<ComponentProps<'div'>, 'defaultValue'> &
  Look & {
    /** the icon that shows an item is open: a chevron that turns, or a plus that becomes a minus */
    indicator?: 'chevron' | 'plus'
    /** the heading level of every item's title, to fit the page's outline */
    headingLevel?: 2 | 3 | 4 | 5 | 6
  } & (
    | {
        /** one item open at a time (the default) */
        type?: 'single'
        value?: string | null
        defaultValue?: string | null
        onValueChange?: (value: string | null) => void
        /** whether the open item can be closed, leaving none open */
        collapsible?: boolean
      }
    | {
        /** any number of items open */
        type: 'multiple'
        value?: string[]
        defaultValue?: string[]
        onValueChange?: (value: string[]) => void
        collapsible?: never
      }
  )

type ItemProps = Omit<ComponentProps<'div'>, 'title' | 'prefix'> & {
  /** names the item for `value` and `defaultValue`; generated when left out */
  value?: string
  /** the heading, always visible */
  title: ReactNode
  /** a muted line under the title */
  description?: ReactNode
  /** an icon before the title */
  prefix?: ReactNode
  disabled?: boolean
}

// context
type Shared = Look & {
  open: string[]
  toggle: (value: string) => void
  locked: boolean
  indicator?: 'chevron' | 'plus'
  headingLevel?: 2 | 3 | 4 | 5 | 6
}
const AccordionContext = createContext<Shared | null>(null)

// functions
const toList = (value: string | string[] | null | undefined): string[] =>
  value == null ? []
  : Array.isArray(value) ? value
  : [value]

const Chevron = () => (
  <svg
    viewBox='0 0 16 16'
    fill='none'
    stroke='currentColor'
    strokeWidth='1.5'
    strokeLinecap='round'
    strokeLinejoin='round'
    aria-hidden='true'
    className='size-4 motion-safe:transition-transform motion-safe:duration-220 motion-safe:ease-out group-data-open/item:rotate-180'>
    <path d='m4 6 4 4 4-4' />
  </svg>
)

// the vertical bar folds away, leaving a minus
const Plus = () => (
  <svg viewBox='0 0 16 16' fill='none' stroke='currentColor' strokeWidth='1.5' strokeLinecap='round' aria-hidden='true' className='size-4'>
    <path d='M3.5 8h9' />
    <path d='M8 3.5v9' className='origin-center motion-safe:transition-transform motion-safe:duration-220 motion-safe:ease-out group-data-open/item:scale-y-0' />
  </svg>
)

// styles
const root = cva('flex w-full flex-col', {
  variants: {
    variant: {
      // rows divided by lines, no frame: for FAQs and long pages
      default: 'border-b border-separator',
      // one bordered box, rows divided inside it
      card: 'overflow-hidden border border-border bg-surface shadow-xs',
      // every item its own card
      separated: 'gap-2',
    },
    radius: { none: null, sm: null, md: null, lg: null },
  },
  compoundVariants: [
    { variant: 'card', radius: 'none', class: 'rounded-none' },
    { variant: 'card', radius: 'sm', class: 'rounded-sm' },
    { variant: 'card', radius: 'md', class: 'rounded-md' },
    { variant: 'card', radius: 'lg', class: 'rounded-lg' },
  ],
  defaultVariants: { variant: 'default', radius: 'sm' },
})

const item = cva('group/item data-disabled:opacity-60', {
  variants: {
    variant: {
      default: 'border-t border-separator',
      card: 'not-first:border-t border-border',
      separated: 'overflow-hidden border border-border bg-surface shadow-xs transition-[border-color] duration-120 hover:border-separator-tertiary',
    },
    radius: { none: null, sm: null, md: null, lg: null },
  },
  compoundVariants: [
    { variant: 'separated', radius: 'none', class: 'rounded-none' },
    { variant: 'separated', radius: 'sm', class: 'rounded-sm' },
    { variant: 'separated', radius: 'md', class: 'rounded-md' },
    { variant: 'separated', radius: 'lg', class: 'rounded-lg' },
  ],
  defaultVariants: { variant: 'default', radius: 'sm' },
})

const trigger = cva(
  [
    'group/trigger flex w-full flex-1 items-start text-start cursor-pointer select-none',
    'transition-[background-color] duration-120 hover:duration-150',
    'disabled:cursor-not-allowed aria-disabled:cursor-default',
    // focus: a 2px ring drawn just inside the row, so it isn't cut by the card or a neighbour
    'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-solid focus-visible:outline-foreground-primary',
  ],
  {
    variants: {
      variant: {
        default: null,
        card: 'hover:not-disabled:bg-surface-secondary',
        separated: 'hover:not-disabled:bg-surface-secondary',
      },
      size: {
        sm: 'gap-2 py-2.5 text-sm',
        md: 'gap-2.5 py-3.5 text-base',
        lg: 'gap-3 py-4.5 text-lg',
      },
      // where the open/close icon sits: at the end of the row, or before the title
      placement: {
        end: null,
        start: '[&>span:last-child]:-order-1',
      },
    },
    compoundVariants: [
      // a framed row is padded on the sides too
      { variant: ['card', 'separated'], size: 'sm', class: 'px-3' },
      { variant: ['card', 'separated'], size: 'md', class: 'px-4' },
      { variant: ['card', 'separated'], size: 'lg', class: 'px-5' },
    ],
    defaultVariants: { variant: 'default', size: 'md', placement: 'end' },
  }
)

const panel = cva('text-foreground-muted', {
  variants: {
    variant: { default: null, card: null, separated: null },
    size: {
      sm: 'pb-3 text-sm',
      md: 'pb-4 text-base',
      lg: 'pb-5 text-lg',
    },
    // under the title, past the icon before it (a start indicator or a prefix)
    indent: { true: null, false: null },
  },
  compoundVariants: [
    { variant: ['card', 'separated'], size: 'sm', class: 'px-3' },
    { variant: ['card', 'separated'], size: 'md', class: 'px-4' },
    { variant: ['card', 'separated'], size: 'lg', class: 'px-5' },
    // the text lines up under the title, past the icon (16px) and the gap
    { indent: true, size: 'sm', class: 'ps-6' },
    { indent: true, size: 'md', class: 'ps-6.5' },
    { indent: true, size: 'lg', class: 'ps-7' },
    { variant: ['card', 'separated'], indent: true, size: 'sm', class: 'ps-9' },
    { variant: ['card', 'separated'], indent: true, size: 'md', class: 'ps-10.5' },
    { variant: ['card', 'separated'], indent: true, size: 'lg', class: 'ps-12' },
  ],
  defaultVariants: { variant: 'default', size: 'md', indent: false },
})
