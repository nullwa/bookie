'use client'

import { type ComponentProps, type FC, type KeyboardEvent, type MouseEvent, type ReactNode, useCallback, useEffect, useId, useRef, useState } from 'react'
import { Button } from './button'
import { followAnchor, placeBeside, type Side } from '../utils/position'
import { useRadius, useSize } from '../utils/theme'
import { tm, cva, type VariantProps } from '../utils/tw-merge'

//#region Component

/**
 * // core/ui/popover.tsx
 * Figma source: → Popover;
 *
 * A panel that opens beside its trigger on a click and stays open until it is dismissed:
 * it can hold links, buttons and small forms, which a tooltip can't. Wraps any child: the
 * wrapper listens for the click itself, so the child needs no ref or props.
 *
 * The panel is a popover in the browser's top layer, so no `overflow` or `z-index` of a
 * parent can clip or cover it. It closes on Escape, on a click outside, when focus leaves it,
 * and on a click on any element inside it marked `data-popover-close`.
 *
 * @param props The trigger, the content, how it opens and where, the look, and every attribute of `<div>` for the panel.
 * @returns The trigger and the panel.
 */
const Popover: FC<Props> = ({
  content,
  children,
  title,
  description,
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  side = 'bottom',
  align = 'start',
  arrow = false,
  closeButton = false,
  closeLabel = 'Close',
  disabled,
  size,
  radius,
  className,
  triggerClassName,
  ...rest
}) => {
  size = useSize(size)
  radius = useRadius(radius, 'lg')
  const id = useId()
  const titleId = `${id}-title`
  const descriptionId = `${id}-description`
  const wrapper = useRef<HTMLSpanElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const [openState, setOpenState] = useState(defaultOpen)
  const open = !disabled && (openProp ?? openState)
  // set when the person opened it, so focus moves in; an open prop or defaultOpen leaves focus where it is
  const focusIn = useRef(false)

  const setOpen = useCallback(
    (next: boolean) => {
      if (openProp === undefined) setOpenState(next)
      onOpenChange?.(next)
    },
    [openProp, onOpenChange]
  )

  // the element that opens it: the child's first focusable element, else the wrapper
  const trigger = useCallback(() => {
    const root = wrapper.current
    if (!root) return null
    const found = [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].find((el) => !panel.current?.contains(el))
    return found ?? root
  }, [])

  const close = useCallback(
    (refocus: boolean) => {
      setOpen(false)
      if (refocus) trigger()?.focus()
    },
    [setOpen, trigger]
  )

  // the listeners below read the latest close, so a new onOpenChange each render doesn't re-register them
  const closeRef = useRef(close)
  closeRef.current = close

  const toggle = () => {
    if (disabled) return
    focusIn.current = !open
    setOpen(!open)
  }

  const place = useCallback(() => {
    const el = panel.current
    const anchor = trigger()?.getBoundingClientRect()
    if (!el || !anchor) return
    el.dataset.side = placeBeside(el, anchor, { side, align, gap: GAP, arrow: { x: 14, y: 14 } })
  }, [side, align, trigger])

  // a child with nothing focusable makes the wrapper a button
  useEffect(() => {
    const root = wrapper.current
    if (!root || trigger() !== root) return
    root.tabIndex = disabled ? -1 : 0
    root.setAttribute('role', 'button')
    return () => {
      root.removeAttribute('tabindex')
      root.removeAttribute('role')
    }
  }, [disabled, trigger])

  // the trigger says what it opens and whether it is open
  useEffect(() => {
    const owner = trigger()
    if (!owner) return
    owner.setAttribute('aria-haspopup', 'dialog')
    owner.setAttribute('aria-controls', id)
    owner.setAttribute('aria-expanded', String(open))
  }, [id, open, disabled, trigger])

  useEffect(() => {
    const owner = trigger()
    return () => {
      for (const name of ['aria-haspopup', 'aria-expanded', 'aria-controls']) owner?.removeAttribute(name)
    }
  }, [trigger])

  // shows or hides the panel; while open, it follows the trigger and listens for the ways to dismiss it
  useEffect(() => {
    const el = panel.current
    const root = wrapper.current
    if (!el || !root) return
    if (!open) {
      if (el.matches(':popover-open')) el.hidePopover()
      return
    }
    if (!el.matches(':popover-open')) {
      el.dataset.side = side
      el.showPopover()
    }
    place()
    if (focusIn.current) {
      focusIn.current = false
      // the first control of the content, the close button only when there is nothing else
      const controls = [...el.querySelectorAll<HTMLElement>(FOCUSABLE)]
      const first = el.querySelector<HTMLElement>('[autofocus], [data-autofocus]') ?? controls.find((c) => c.dataset.slot !== 'popover-close') ?? controls[0]
      ;(first ?? el).focus({ preventScroll: true })
    }

    const token = {}
    stack.push(token)
    // Escape closes the innermost open popover only
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || stack.at(-1) !== token) return
      e.preventDefault()
      closeRef.current(true)
    }
    // a press anywhere outside the trigger and the panel; a nested popover's panel sits inside this one, so it counts as inside
    const onPointerDown = (e: PointerEvent) => {
      if (!root.contains(e.target as Node)) closeRef.current(false)
    }
    // Tab past the last control, or focus moved elsewhere
    const onFocusOut = (e: FocusEvent) => {
      const next = e.relatedTarget as Node | null
      if (next && !root.contains(next)) closeRef.current(false)
    }
    // the panel can change size while open, e.g. a form showing an error
    const resize = new ResizeObserver(place)
    resize.observe(el)
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onPointerDown, true)
    root.addEventListener('focusout', onFocusOut)
    const unfollow = followAnchor(place)
    return () => {
      stack.splice(stack.indexOf(token), 1)
      resize.disconnect()
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onPointerDown, true)
      root.removeEventListener('focusout', onFocusOut)
      unfollow()
    }
  }, [open, side, place])

  const onClick = (e: MouseEvent) => {
    const target = e.target as HTMLElement
    if (panel.current?.contains(target)) {
      // any element marked data-popover-close dismisses it, so server-rendered content needs no handler
      const closer = target.closest('[data-popover-close]')
      if (closer && closer.closest('[data-slot=popover]') === panel.current) close(true)
      return
    }
    toggle()
  }

  // the wrapper is the trigger only when the child has nothing focusable
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.target !== wrapper.current || (e.key !== 'Enter' && e.key !== ' ')) return
    e.preventDefault()
    toggle()
  }

  const heading = title || description || closeButton

  return (
    <span ref={wrapper} data-slot='popover-trigger' data-state={open ? 'open' : 'closed'} className={tm('inline-flex w-fit', triggerClassName)} onClick={onClick} onKeyDown={onKeyDown}>
      {children}
      <div
        ref={panel}
        id={id}
        role='dialog'
        popover='manual'
        tabIndex={-1}
        data-slot='popover'
        aria-labelledby={title ? titleId : undefined}
        aria-describedby={description ? descriptionId : undefined}
        className={tm(panelStyles({ size, radius }), className)}
        {...rest}>
        <div data-slot='popover-body' className={tm(BODY, PAD[size ?? 'md'])}>
          {heading && (
            <div data-slot='popover-header' className='flex items-start gap-3'>
              <div className='flex min-w-0 flex-1 flex-col gap-1'>
                {title && (
                  <p id={titleId} className='font-semibold text-foreground-primary'>
                    {title}
                  </p>
                )}
                {description && (
                  <p id={descriptionId} className='text-foreground-muted'>
                    {description}
                  </p>
                )}
              </div>
              {closeButton && <Button aria-label={closeLabel} data-slot='popover-close' data-popover-close variant='ghost' state='neutral' size='sm' prefix={<CloseIcon />} className={CLOSE} />}
            </div>
          )}
          {content}
        </div>
        {arrow && <span aria-hidden='true' className={ARROW} />}
      </div>
    </span>
  )
}
Popover.displayName = 'Popover'

export { Popover }

//#endregion

//#region Types

/**
 * The popover's props, and every attribute of `<div>` for its panel.
 */
type Props = Omit<ComponentProps<'div'>, 'content' | 'children' | 'title'> &
  VariantProps<typeof panelStyles> & {
    /**
     * What the panel holds: text, links, buttons or a small form.
     */
    content: ReactNode
    /**
     * The trigger: any element or component, usually a button.
     */
    children: ReactNode
    /**
     * A heading at the top of the panel, which also names it for screen readers; without one, pass `aria-label`.
     */
    title?: ReactNode
    /**
     * A line under the title.
     */
    description?: ReactNode
    /**
     * Opens or closes it from outside; leave unset to let the popover keep its own state.
     */
    open?: boolean
    /**
     * Opens it on the first render, without moving focus.
     */
    defaultOpen?: boolean
    /**
     * Called with `true` when it opens and `false` when it closes.
     */
    onOpenChange?: (open: boolean) => void
    /**
     * The preferred side; it flips to the opposite side when there is no room.
     */
    side?: Side
    /**
     * How the panel lines up with the trigger along that side.
     * Above or below it, `start` is the right edge in right-to-left text.
     */
    align?: 'start' | 'center' | 'end'
    /**
     * A small arrow pointing at the trigger.
     */
    arrow?: boolean
    /**
     * A close button in the top corner.
     */
    closeButton?: boolean
    /**
     * The close button's name for screen readers.
     */
    closeLabel?: string
    /**
     * Keeps it closed and the trigger inert to clicks.
     */
    disabled?: boolean
    /**
     * Classes for the inline wrapper around the trigger, e.g. `w-full` for a block child.
     */
    triggerClassName?: string
  }

//#endregion

//#region Constants

/**
 * Px between the trigger and the panel.
 */
const GAP = 8

/**
 * What can take focus, to find the trigger and the first control of the panel.
 */
export const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

/**
 * The open popovers, innermost last, shared by every popover on the page.
 */
const stack: object[] = []

//#endregion

//#region Styles

/**
 * The panel, which Hover card uses too.
 * Opens in 150ms: a fade and a 4px slide away from the trigger. Closes in 100ms with a fade. With reduced motion it only
 * fades. `allow-discrete` lets the popover's display animate too.
 */
export const panelStyles = cva(
  [
    // the popover's own inset and margin would centre it in the window; it is placed by `left` and `top` instead
    'fixed inset-auto m-0 overflow-visible',
    'max-w-[calc(100vw-16px)] border border-border bg-surface text-foreground-primary shadow-lg outline-none',
    'opacity-0 transition-[opacity,translate,display,overlay] transition-discrete duration-100 ease-in',
    'open:opacity-100 open:duration-150 open:ease-out starting:open:opacity-0',
    // the slide starts on the trigger's side of the panel
    'motion-safe:data-[side=top]:starting:open:translate-y-1 motion-safe:data-[side=bottom]:starting:open:-translate-y-1',
    'motion-safe:data-[side=left]:starting:open:translate-x-1 motion-safe:data-[side=right]:starting:open:-translate-x-1',
  ],
  {
    variants: {
      size: {
        sm: 'w-64 text-sm',
        md: 'w-72 text-base',
        lg: 'w-80 text-base',
      },
      radius: {
        none: 'rounded-none',
        sm: 'rounded-sm',
        md: 'rounded-md',
        lg: 'rounded-lg',
      },
    },
    defaultVariants: { size: 'md', radius: 'sm' },
  }
)

/**
 * The scrolling part.
 * It sits inside the panel, so a tall one never runs off the window and the arrow outside it isn't clipped.
 */
export const BODY = 'flex max-h-[calc(100vh-16px)] flex-col overflow-auto rounded-[inherit] scrollbar-thin'

/**
 * The padding and the gap between the parts, by size.
 */
export const PAD = { sm: 'gap-2.5 p-3', md: 'gap-3 p-4', lg: 'gap-4 p-5' }

/**
 * What the close button changes on Button: muted until hovered, a 16px icon, and pulled towards the corner.
 */
const CLOSE = '-me-1.5 -mt-1 shrink-0 text-foreground-muted hover:text-foreground-primary [&_svg]:size-4'

/**
 * The arrow.
 * A small square turned 45°, half of it outside the panel, with the panel's border on its two outer sides.
 */
export const ARROW = [
  'pointer-events-none absolute size-2.5 rotate-45 border-border bg-surface',
  '[[data-side=top]>&]:-bottom-[5px] [[data-side=top]>&]:left-(--arrow) [[data-side=top]>&]:-translate-x-1/2 [[data-side=top]>&]:border-r [[data-side=top]>&]:border-b',
  '[[data-side=bottom]>&]:-top-[5px] [[data-side=bottom]>&]:left-(--arrow) [[data-side=bottom]>&]:-translate-x-1/2 [[data-side=bottom]>&]:border-l [[data-side=bottom]>&]:border-t',
  '[[data-side=left]>&]:-right-[5px] [[data-side=left]>&]:top-(--arrow) [[data-side=left]>&]:-translate-y-1/2 [[data-side=left]>&]:border-r [[data-side=left]>&]:border-t',
  '[[data-side=right]>&]:-left-[5px] [[data-side=right]>&]:top-(--arrow) [[data-side=right]>&]:-translate-y-1/2 [[data-side=right]>&]:border-l [[data-side=right]>&]:border-b',
].join(' ')

//#endregion

//#region Helpers

/**
 * The × of the close button.
 *
 * @returns The icon.
 */
const CloseIcon = () => (
  <svg viewBox='0 0 16 16' fill='none' stroke='currentColor' strokeWidth='1.5' strokeLinecap='round' aria-hidden='true' className='size-4'>
    <path d='M4 4l8 8M12 4l-8 8' />
  </svg>
)

//#endregion
