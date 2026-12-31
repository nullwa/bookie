'use client'

import { type ComponentProps, type FC, type FocusEvent, type PointerEvent, type ReactNode, useCallback, useEffect, useId, useRef } from 'react'
import { followAnchor, placeBeside, type Side } from '../utils/position'
import { useRadius } from '../utils/theme'
import { tm, cva, type VariantProps } from '../utils/tw-merge'

//#region Component

/**
 * // core/ui/tooltip.tsx
 * Figma source: → Tooltip;
 *
 * A short label that appears when a pointer rests on its trigger, or when the trigger gets
 * keyboard focus. Wraps any child: the wrapper listens for hover and focus itself, so the
 * child needs no ref or props.
 *
 * The bubble is a popover in the browser's top layer, so no `overflow` or `z-index` of a
 * parent can clip or cover it. It is placed beside the trigger and flips to the other
 * side when there is no room.
 *
 * @param props What it says, the trigger, where and when it opens, the look, and every attribute of `<span>` for the bubble.
 * @returns The trigger and its tooltip.
 */
const Tooltip: FC<Props> = ({ content, children, side = 'top', align = 'center', delay = 400, disabled, arrow = true, radius, className, triggerClassName, ...rest }) => {
  radius = useRadius(radius, 'lg')
  const id = useId()
  const wrapper = useRef<HTMLSpanElement>(null)
  const bubble = useRef<HTMLSpanElement>(null)
  const openTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const closeTimer = useRef<ReturnType<typeof setTimeout>>(undefined)

  const place = useCallback(() => {
    const el = bubble.current
    const trigger = wrapper.current
    if (!el || !trigger) return
    el.dataset.side = placeBeside(el, trigger.getBoundingClientRect(), { side, align, gap: GAP, arrow: { x: 10, y: 8 } })
  }, [side, align])

  const show = useCallback(() => {
    const el = bubble.current
    if (!el || disabled || el.matches(':popover-open')) return
    el.dataset.side = side
    el.showPopover()
    place()
  }, [disabled, side, place])

  const hide = useCallback(() => {
    clearTimeout(openTimer.current)
    clearTimeout(closeTimer.current)
    const el = bubble.current
    if (el?.matches(':popover-open')) {
      el.hidePopover()
      lastClosed = Date.now()
    }
  }, [])

  // a short wait before opening, skipped when another tooltip has just closed, so moving along a toolbar feels instant
  const scheduleShow = () => {
    clearTimeout(closeTimer.current)
    clearTimeout(openTimer.current)
    if (Date.now() - lastClosed < SKIP_DELAY) show()
    else openTimer.current = setTimeout(show, delay)
  }
  // a short grace period before closing, so the pointer can cross the gap onto the bubble
  const scheduleHide = () => {
    clearTimeout(openTimer.current)
    clearTimeout(closeTimer.current)
    closeTimer.current = setTimeout(hide, 100)
  }

  // the tooltip describes the trigger's focusable element; a child with nothing focusable makes the wrapper focusable
  useEffect(() => {
    const root = wrapper.current
    if (!root) return
    const target = root.querySelector<HTMLElement>(FOCUSABLE)
    const owner = target ?? root
    if (!target && !disabled) root.tabIndex = 0
    const previous = owner.getAttribute('aria-describedby')
    owner.setAttribute('aria-describedby', [previous, id].filter(Boolean).join(' '))
    return () => {
      if (previous) owner.setAttribute('aria-describedby', previous)
      else owner.removeAttribute('aria-describedby')
      if (!target) root.removeAttribute('tabindex')
    }
  }, [id, disabled])

  // while open: Escape closes it, and scrolling or resizing moves it with the trigger
  useEffect(() => {
    const el = bubble.current
    if (!el) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || !el.matches(':popover-open')) return
      // hides the tooltip only, not a dialog it sits in
      e.preventDefault()
      hide()
    }
    let unfollow: (() => void) | undefined
    const onToggle = (e: Event) => {
      unfollow?.()
      unfollow = undefined
      if ((e as ToggleEvent).newState === 'open') {
        document.addEventListener('keydown', onKey)
        unfollow = followAnchor(place)
      } else document.removeEventListener('keydown', onKey)
    }
    el.addEventListener('toggle', onToggle)
    return () => {
      el.removeEventListener('toggle', onToggle)
      document.removeEventListener('keydown', onKey)
      unfollow?.()
      clearTimeout(openTimer.current)
      clearTimeout(closeTimer.current)
    }
  }, [hide, place])

  useEffect(() => {
    if (disabled) hide()
  }, [disabled, hide])

  // touch has no hover: a tap is a click, and the tooltip stays out of the way
  const onPointerEnter = (e: PointerEvent) => e.pointerType !== 'touch' && scheduleShow()
  // only keyboard focus opens it, not the focus a mouse click leaves behind
  const onFocus = (e: FocusEvent) => (e.target as HTMLElement).matches(':focus-visible') && show()

  return (
    <span ref={wrapper} data-slot='tooltip-trigger' className={tm('inline-flex w-fit', triggerClassName)} onPointerEnter={onPointerEnter} onPointerLeave={scheduleHide} onPointerDown={hide} onFocus={onFocus} onBlur={hide}>
      {children}
      <span ref={bubble} id={id} role='tooltip' popover='manual' data-slot='tooltip' onPointerEnter={() => clearTimeout(closeTimer.current)} onPointerLeave={scheduleHide} className={tm(styles({ radius }), className)} {...rest}>
        {content}
        {arrow && <span aria-hidden='true' className={ARROW} />}
      </span>
    </span>
  )
}
Tooltip.displayName = 'Tooltip'

export { Tooltip }

//#endregion

//#region Types

/**
 * The tooltip's props, and every attribute of `<span>` for its bubble.
 */
type Props = Omit<ComponentProps<'span'>, 'content' | 'children'> &
  VariantProps<typeof styles> & {
    /**
     * What the tooltip says: keep it short, it can't hold links or buttons.
     */
    content: ReactNode
    /**
     * The trigger: any element or component.
     */
    children: ReactNode
    /**
     * The preferred side; it flips to the opposite side when there is no room.
     */
    side?: Side
    /**
     * How the bubble lines up with the trigger along that side.
     * Above or below it, `start` is the right edge in right-to-left text.
     */
    align?: 'start' | 'center' | 'end'
    /**
     * Milliseconds the pointer rests before it opens; keyboard focus opens it at once.
     */
    delay?: number
    /**
     * Turns the tooltip off and leaves the trigger as it is.
     */
    disabled?: boolean
    /**
     * A small arrow pointing at the trigger.
     */
    arrow?: boolean
    /**
     * Classes for the inline wrapper around the trigger, e.g. `w-full` for a block child.
     */
    triggerClassName?: string
  }

//#endregion

//#region Constants

/**
 * The px between the trigger and the bubble.
 */
const GAP = 8

/**
 * How long after one tooltip closes the next opens without its delay, in ms.
 */
const SKIP_DELAY = 300

/**
 * What can take focus, to find the element the tooltip describes.
 */
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

//#endregion

//#region State

/**
 * When a tooltip last closed.
 * Every tooltip on the page shares it.
 */
let lastClosed = 0

//#endregion

//#region Styles

/**
 * The bubble.
 * Opens in 150ms: a fade and a 4px slide away from the trigger. Closes in 100ms with a fade. With reduced motion it only
 * fades. `allow-discrete` lets the popover's display animate too.
 */
const styles = cva(
  [
    // the popover's own inset and margin would centre it in the window; it is placed by `left` and `top` instead
    'fixed inset-auto m-0 overflow-visible',
    'max-w-64 px-2 py-1 text-sm font-medium leading-snug text-pretty',
    'bg-eclipse text-snow shadow-md dark:bg-snow dark:text-eclipse',
    'pointer-events-auto select-none',
    'opacity-0 transition-[opacity,translate,display,overlay] transition-discrete duration-100 ease-in',
    'open:opacity-100 open:duration-150 open:ease-out starting:open:opacity-0',
    // the slide starts on the trigger's side of the bubble
    'motion-safe:data-[side=top]:starting:open:translate-y-1 motion-safe:data-[side=bottom]:starting:open:-translate-y-1',
    'motion-safe:data-[side=left]:starting:open:translate-x-1 motion-safe:data-[side=right]:starting:open:-translate-x-1',
  ],
  {
    variants: {
      radius: {
        none: 'rounded-none',
        sm: 'rounded-sm',
        md: 'rounded-md',
        lg: 'rounded-lg',
      },
    },
    defaultVariants: { radius: 'sm' },
  }
)

/**
 * The arrow.
 * A small square turned 45°, half of it outside the bubble, centred on `--arrow`.
 */
const ARROW = [
  'pointer-events-none absolute size-2 rotate-45 bg-inherit',
  'in-data-[side=top]:-bottom-1 in-data-[side=top]:left-(--arrow) in-data-[side=top]:-translate-x-1/2',
  'in-data-[side=bottom]:-top-1 in-data-[side=bottom]:left-(--arrow) in-data-[side=bottom]:-translate-x-1/2',
  'in-data-[side=left]:-right-1 in-data-[side=left]:top-(--arrow) in-data-[side=left]:-translate-y-1/2',
  'in-data-[side=right]:-left-1 in-data-[side=right]:top-(--arrow) in-data-[side=right]:-translate-y-1/2',
].join(' ')

//#endregion
