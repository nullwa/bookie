'use client'

import { type ComponentProps, type FC, type KeyboardEvent, type ReactNode, useEffect, useRef, useState } from 'react'
import { Button } from './button'
import { useRadius, useSize } from '../utils/theme'
import { tm, cva, type VariantProps } from '../utils/tw-merge'

//#region Component

/**
 * // core/ui/alert.tsx
 * Figma source: → Alert;
 *
 * An alert tells people something about the page or their task that they should know now:
 * a problem to fix, a change that worked, a limit coming up. It sits in the page, not over it.
 *
 * `default` is a quiet card: the surface, a hairline and a resting shadow, the state only in the icon.
 * `filled` is a tint of the state, `outline` a border in it, `solid` the colour itself (as on Badge and Button).
 * Text follows the library's scale: one size for the title and the description, the description muted.
 *
 * `error` is `role='alert'`, read out at once; the other states are `role='status'`, read when the reader is free.
 * Hiding (the ×, Escape, or `open={false}`) folds the height away, then the alert leaves the page.
 * If focus was inside, it moves on to the next control on the page instead of being lost.
 *
 * @param props The title and details, the actions, how it is hidden, the look, and every attribute of `<div>`.
 * @returns The alert, or `null` once it is hidden.
 */
const Alert: FC<Props> = ({ title, children, icon, actions, layout = 'stacked', open, dismissible, onDismiss, dismissLabel = 'Dismiss', variant = 'default', state = 'info', size, radius, role, className, onKeyDown, ...rest }) => {
  size = useSize(size)
  radius = useRadius(radius, 'lg')
  const ref = useRef<HTMLDivElement>(null)
  const [dismissed, setDismissed] = useState(false)
  const shown = open ?? !dismissed
  const [mounted, setMounted] = useState(shown)

  // stays on the page while it folds away, then unmounts; comes back when shown again
  useEffect(() => {
    if (shown) return setMounted(true)
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const timer = window.setTimeout(
      () => {
        setMounted(false)
        // uncontrolled: tell the parent once the alert has gone
        if (open === undefined) onDismiss?.()
      },
      reduce ? 0 : 200
    )
    return () => window.clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown])

  if (!mounted && !shown) return null

  const closable = dismissible || !!onDismiss

  const dismiss = () => {
    handOffFocus(ref.current)
    // controlled: the parent decides, so it hears about the click at once
    if (open !== undefined) return onDismiss?.()
    setDismissed(true)
  }

  // Escape closes it while focus is inside, and stops there so a dialog around it stays open
  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    onKeyDown?.(event)
    if (event.defaultPrevented || !closable || event.key !== 'Escape') return
    event.preventDefault()
    event.stopPropagation()
    dismiss()
  }

  const shownIcon = icon === false ? null : (icon ?? STATE_ICONS[state ?? 'info'])
  const hasText = children !== undefined && children !== null && children !== false && children !== ''
  const inline = layout === 'inline'
  const solid = variant === 'solid'
  const part = PARTS[size ?? 'md']
  const name = typeof title === 'string' ? `${dismissLabel}: ${title}` : dismissLabel

  return (
    // the outer grid folds the height between 0 and auto, so the content around it slides instead of jumping
    <div
      ref={ref}
      inert={!shown}
      className={tm(
        'grid grid-rows-[1fr] motion-safe:transition-[grid-template-rows,opacity] motion-safe:duration-200 motion-safe:ease-out motion-safe:starting:grid-rows-[0fr] motion-safe:starting:opacity-0',
        !shown && 'grid-rows-[0fr] opacity-0 motion-safe:ease-in'
      )}>
      {/* clipped only while folded, so the shadow and the focus ring show when it's open */}
      <div className={tm('min-h-0', !shown && 'overflow-hidden')}>
        <div data-slot='alert' data-variant={variant} data-state={state} data-size={size} role={role ?? (state === 'error' ? 'alert' : 'status')} onKeyDown={handleKeyDown} className={tm(styles({ variant, state, size, radius }), className)} {...rest}>
          {/* one line tall, so the icon sits centred on the title's first line; the key pops it in again when the state changes */}
          {shownIcon && (
            <span key={state} aria-hidden='true' className={tm(ICON, part.icon, solid ? 'text-current' : ink({ state }))}>
              {shownIcon}
            </span>
          )}

          {/* inline: the actions sit at the end of the row, and wrap under the text when there isn't room */}
          <div className={tm('min-w-0 flex-1', inline && 'flex flex-wrap items-center gap-x-4 gap-y-2')}>
            <div className={tm('flex flex-col', inline && 'min-w-[min(100%,14rem)] flex-1')}>
              {/* a new title or text remounts with its key and slides in over the old one */}
              <span key={typeof title === 'string' ? title : undefined} className={tm('font-medium text-pretty first-letter:uppercase', heading({ variant, state }), SWAP)}>
                {title}
              </span>
              {hasText && (
                <div key={typeof children === 'string' ? children : undefined} className={tm('text-pretty', solid ? 'opacity-90' : 'text-foreground-muted', SWAP)}>
                  {children}
                </div>
              )}
            </div>
            {actions && <div className={tm('flex flex-wrap items-center gap-2', inline ? tm('shrink-0', part.inline) : part.actions)}>{actions}</div>}
          </div>

          {closable && (
            <Button
              aria-label={name}
              onClick={dismiss}
              variant='ghost'
              state='neutral'
              size={part.button}
              prefix={
                <svg viewBox='0 0 16 16' fill='none' stroke='currentColor' strokeWidth='1.5' strokeLinecap='round' aria-hidden='true'>
                  <path d='m4.5 4.5 7 7m0-7-7 7' />
                </svg>
              }
              className={tm(CLOSE, part.close, corner({ radius }), solid ? 'hover:bg-current/15' : 'hover:bg-eclipse/10 dark:hover:bg-snow/10')}
            />
          )}
        </div>
      </div>
    </div>
  )
}
Alert.displayName = 'Alert'
export { Alert }

//#endregion

//#region Types

/**
 * The alert's props, and every attribute of `<div>`.
 */
type Props = Omit<ComponentProps<'div'>, 'title'> &
  VariantProps<typeof styles> & {
    /**
     * The headline, in a few words: "Card expires soon".
     */
    title: ReactNode
    /**
     * The details: what happened and what to do next.
     */
    children?: ReactNode
    /**
     * Replaces the state's icon; `false` shows none.
     */
    icon?: ReactNode | false
    /**
     * Buttons or links: "Update card".
     */
    actions?: ReactNode
    /**
     * `stacked`: the actions under the text; `inline`: at the end of the row, for short messages.
     */
    layout?: 'stacked' | 'inline'
    /**
     * Shows or hides it from outside; hiding folds it away. Leave it out to let the × hide it.
     */
    open?: boolean
    /**
     * Shows the × (it also shows whenever `onDismiss` is given).
     */
    dismissible?: boolean
    /**
     * With `open`: called when the × is pressed. Without: called once the alert has folded away.
     */
    onDismiss?: () => void
    /**
     * The × button's name for screen readers, followed by the title: "Dismiss: Card expires soon".
     */
    dismissLabel?: string
  }

//#endregion

//#region Constants

/**
 * What can take focus, to find where it goes when the alert leaves.
 */
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

/**
 * The parts that grow with `size`, on the library's steps.
 * Icons are 14, 16 and 18px, like Button and Input. The × is a Button of 24, 28 and 32px (`button` is its size,
 * `close` what differs from it), pulled into the corner so it adds no height.
 */
const PARTS = {
  sm: { icon: '[&_svg]:size-3.5', actions: 'mt-2', inline: '-my-1', button: 'sm', close: '-my-0.5 -me-1 data-[onlyicon=true]:size-6' },
  md: { icon: '[&_svg]:size-4', actions: 'mt-3', inline: '-my-0.5', button: 'sm', close: '-my-0.5 -me-1.5 [&_svg]:size-4' },
  lg: { icon: '[&_svg]:size-4.5', actions: 'mt-3', inline: '-my-0.5', button: 'md', close: '-my-1 -me-2 [&_svg]:size-4.5' },
} as const

//#endregion

//#region Icons

/**
 * The frame the state icons are drawn in.
 *
 * @param props The icon's paths, as `children`.
 * @returns The icon.
 */
const Svg = ({ children }: { children: ReactNode }) => (
  <svg viewBox='0 0 16 16' fill='none' stroke='currentColor' strokeWidth='1.5' strokeLinecap='round' strokeLinejoin='round' aria-hidden='true'>
    {children}
  </svg>
)

/**
 * The "i" in a circle, for `info` and `default`.
 */
const INFO = (
  <Svg>
    <circle cx='8' cy='8' r='6.25' />
    <path d='M8 7.25V11M8 5h.01' />
  </Svg>
)

/**
 * The icon of each state.
 */
const STATE_ICONS: Record<NonNullable<VariantProps<typeof styles>['state']>, ReactNode> = {
  default: INFO,
  info: INFO,
  brand: (
    <Svg>
      <path d='M8 1.75 9.6 6.4 14.25 8 9.6 9.6 8 14.25 6.4 9.6 1.75 8 6.4 6.4z' />
    </Svg>
  ),
  success: (
    <Svg>
      <circle cx='8' cy='8' r='6.25' />
      <path d='m5.5 8.25 1.75 1.75 3.25-3.75' />
    </Svg>
  ),
  warning: (
    <Svg>
      <path d='M7.13 2.5a1 1 0 0 1 1.74 0l5.5 9.75a1 1 0 0 1-.87 1.5H2.5a1 1 0 0 1-.87-1.5z' />
      <path d='M8 6.25V9M8 11.25h.01' />
    </Svg>
  ),
  error: (
    <Svg>
      <circle cx='8' cy='8' r='6.25' />
      <path d='m5.75 5.75 4.5 4.5m0-4.5-4.5 4.5' />
    </Svg>
  ),
}

//#endregion

//#region Styles

/**
 * The icon's box.
 * One line tall, so the icon sits centred on the title's first line; a new state pops it in again.
 */
const ICON = 'flex h-lh shrink-0 items-center motion-safe:transition-[scale,opacity] motion-safe:duration-200 motion-safe:ease-out motion-safe:starting:scale-75 motion-safe:starting:opacity-0'

/**
 * New words.
 * They fade in and settle 2px down, like the alert's own entrance.
 */
const SWAP = 'motion-safe:transition-[opacity,translate] motion-safe:duration-200 motion-safe:ease-out motion-safe:starting:-translate-y-0.5 motion-safe:starting:opacity-0'

/**
 * What the × changes on Button.
 * It takes the alert's text colour, at 60% until it is hovered or focused, so it reads on every variant.
 */
const CLOSE = 'shrink-0 text-current/60 hover:text-current focus-visible:text-current'

/**
 * The card.
 */
const styles = cva('flex w-full items-start border text-foreground-primary', {
  variants: {
    variant: {
      // a quiet card, like Accordion's: the colour lives only in the icon
      default: 'border-border bg-surface shadow-xs',
      // a tint of the state, its border the same tone, like Badge's `filled`
      filled: null,
      // the surface, with a border in the state colour, like Badge's `outline`
      outline: 'bg-surface shadow-xs',
      // the state colour itself, for the one message on the page that can't be missed
      solid: null,
    },
    state: { default: null, brand: null, info: null, success: null, warning: null, error: null },
    // the library's type steps (text-sm then text-base); padded 10×8, 12 and 16px
    size: {
      sm: 'gap-2 px-2.5 py-2 text-sm',
      md: 'gap-2.5 p-3 text-base',
      lg: 'gap-3 p-4 text-base',
    },
    radius: { none: 'rounded-none', sm: 'rounded-sm', md: 'rounded-md', lg: 'rounded-lg' },
  },
  compoundVariants: [
    // ─── filled ───────────────────────────────────────────────────────────────
    { variant: 'filled', state: 'default', class: 'border-surface-secondary bg-surface-secondary' },
    { variant: 'filled', state: 'brand', class: 'border-brand-alt bg-brand-alt' },
    { variant: 'filled', state: 'info', class: 'border-info-alt bg-info-alt' },
    { variant: 'filled', state: 'success', class: 'border-success-alt bg-success-alt' },
    { variant: 'filled', state: 'warning', class: 'border-warning-alt bg-warning-alt' },
    { variant: 'filled', state: 'error', class: 'border-error-alt bg-error-alt' },
    // ─── outline ──────────────────────────────────────────────────────────────
    { variant: 'outline', state: 'default', class: 'border-eclipse dark:border-snow' },
    { variant: 'outline', state: 'brand', class: 'border-brand' },
    { variant: 'outline', state: 'info', class: 'border-info' },
    { variant: 'outline', state: 'success', class: 'border-success' },
    { variant: 'outline', state: 'warning', class: 'border-warning' },
    { variant: 'outline', state: 'error', class: 'border-error' },
    // ─── solid ────────────────────────────────────────────────────────────────
    { variant: 'solid', state: 'default', class: 'border-eclipse bg-eclipse text-snow dark:border-snow dark:bg-snow dark:text-eclipse' },
    { variant: 'solid', state: 'brand', class: 'border-brand bg-brand text-brand-foreground' },
    { variant: 'solid', state: 'info', class: 'border-info bg-info text-info-foreground' },
    { variant: 'solid', state: 'success', class: 'border-success bg-success text-success-foreground' },
    { variant: 'solid', state: 'warning', class: 'border-warning bg-warning text-warning-foreground' },
    { variant: 'solid', state: 'error', class: 'border-error bg-error text-error-foreground' },
  ],
  defaultVariants: { variant: 'default', state: 'info', size: 'md', radius: 'sm' },
})

/**
 * The icon's colour: the state's strong shade.
 */
const ink = cva('', {
  variants: {
    state: {
      default: 'text-foreground-primary',
      brand: 'text-brand-alt-foreground',
      info: 'text-info-alt-foreground',
      success: 'text-success-alt-foreground',
      warning: 'text-warning-alt-foreground',
      error: 'text-error-alt-foreground',
    },
  },
  defaultVariants: { state: 'info' },
})

/**
 * The title's colour.
 * Primary on the quiet card; on `filled` and `outline` it takes the state's strong shade, as Badge's text does.
 */
const heading = cva('', {
  variants: {
    variant: { default: 'text-foreground-primary', filled: null, outline: null, solid: null },
    state: { default: null, brand: null, info: null, success: null, warning: null, error: null },
  },
  compoundVariants: [
    { variant: ['filled', 'outline'], state: 'default', class: 'text-foreground-primary' },
    { variant: ['filled', 'outline'], state: 'brand', class: 'text-brand-alt-foreground' },
    { variant: ['filled', 'outline'], state: 'info', class: 'text-info-alt-foreground' },
    { variant: ['filled', 'outline'], state: 'success', class: 'text-success-alt-foreground' },
    { variant: ['filled', 'outline'], state: 'warning', class: 'text-warning-alt-foreground' },
    { variant: ['filled', 'outline'], state: 'error', class: 'text-error-alt-foreground' },
  ],
})

/**
 * The corners of the buttons inside.
 * A step tighter than the card's, so they nest inside them.
 */
const corner = cva('', {
  variants: { radius: { none: 'rounded-none', sm: 'rounded-xs', md: 'rounded-sm', lg: 'rounded-md' } },
  defaultVariants: { radius: 'sm' },
})

//#endregion

//#region Helpers

/**
 * Moves focus out of a closing alert.
 * It goes to the next control after it, else the one before, so the keyboard keeps its place.
 *
 * @param root The alert.
 */
function handOffFocus(root: HTMLElement | null) {
  if (!root || !root.contains(document.activeElement)) return
  const all = [...document.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => !root.contains(el) && el.checkVisibility?.() !== false)
  const next = all.find((el) => root.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING)
  const previous = all.findLast((el) => root.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_PRECEDING)
  ;(next ?? previous)?.focus({ preventScroll: true })
}

//#endregion
