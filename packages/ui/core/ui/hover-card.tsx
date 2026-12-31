'use client'

import { type ComponentProps, type FC, type FocusEvent, type PointerEvent, type ReactNode, useCallback, useEffect, useId, useRef, useState } from 'react'
import { ARROW, BODY, FOCUSABLE, PAD, panelStyles } from './popover'
import { followAnchor, placeBeside, type Side } from '../utils/position'
import { useRadius, useSize } from '../utils/theme'
import { tm, type VariantProps } from '../utils/tw-merge'

//#region Component

/**
 * // core/ui/hover-card.tsx
 * Figma source: → Hover card;
 *
 * A preview of what is behind a link or a name, such as a person's profile.
 * It opens when a mouse rests on its trigger or the trigger gets keyboard focus, and stays open while either is on the
 * card, so it can hold links and buttons. A click still does what the trigger does. Touch has no hover: a tap only clicks.
 *
 * It looks like Popover, and is a popover in the browser's top layer too, so no `overflow` or `z-index` of a parent can
 * clip or cover it. The content is rendered the first time it opens.
 *
 * @param props The content, the trigger, when it opens and where, the look, and every attribute of `<span>` for the card.
 * @returns The trigger and its card.
 */
const HoverCard: FC<Props> = ({ content, children, side = 'bottom', align = 'start', delay = 500, closeDelay = 200, onOpenChange, arrow = false, disabled = false, size, radius, className, triggerClassName, ...rest }) => {
  size = useSize(size)
  radius = useRadius(radius, 'lg')
  const id = useId()
  const wrapper = useRef<HTMLSpanElement>(null)
  const card = useRef<HTMLSpanElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const hovered = useRef(false)
  // set while Escape gives focus back, which would open the card again
  const returning = useRef(false)
  const [openState, setOpenState] = useState(false)
  // once opened, the content stays, so it is there while the card fades out
  const [used, setUsed] = useState(false)
  const open = openState && !disabled

  // the element it is about: the child's first focusable element, else the wrapper
  const trigger = useCallback(() => {
    const root = wrapper.current
    return [...(root?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])].find((el) => !card.current?.contains(el)) ?? root
  }, [])

  const change = (next: boolean) => {
    clearTimeout(timer.current)
    if (next === open || (next && disabled)) return
    setOpenState(next)
    if (next) setUsed(true)
    onOpenChange?.(next)
  }

  // the timers and listeners below read the latest one, so a new onOpenChange each render doesn't restart them
  const changeRef = useRef(change)
  useEffect(() => {
    changeRef.current = change
  })

  const scheduleOpen = () => {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => changeRef.current(true), delay)
  }
  // the wait lets the pointer cross the gap onto the card; it stays for a pointer or a keyboard still on it
  const scheduleClose = () => {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      const root = wrapper.current
      if (hovered.current || root?.matches(':focus-visible') || root?.querySelector(':focus-visible')) return
      changeRef.current(false)
    }, closeDelay)
  }

  const place = useCallback(() => {
    const el = card.current
    const anchor = trigger()?.getBoundingClientRect()
    if (el && anchor) el.dataset.side = placeBeside(el, anchor, { side, align, gap: GAP, arrow: { x: 14, y: 14 } })
  }, [side, align, trigger])

  // the trigger points at its card; a child with nothing focusable makes the wrapper focusable
  useEffect(() => {
    const root = wrapper.current
    const owner = trigger()
    if (!root || !owner || disabled) return
    if (owner === root) root.tabIndex = 0
    owner.setAttribute('aria-details', id)
    return () => {
      owner.removeAttribute('aria-details')
      if (owner === root) root.removeAttribute('tabindex')
    }
  }, [id, disabled, trigger])

  useEffect(() => () => clearTimeout(timer.current), [])

  // shows or hides the card; while open, it follows the trigger, its own size and Escape
  useEffect(() => {
    const el = card.current
    if (!el || !open) return
    el.dataset.side = side
    el.showPopover()
    place()

    const onKey = (e: KeyboardEvent) => {
      // something open inside the card, such as a menu, closes first
      if (e.key !== 'Escape' || el.querySelector(':popover-open')) return
      // closes the card only, not a dialog or a popover it sits in
      e.preventDefault()
      if (el.contains(document.activeElement)) {
        returning.current = true
        trigger()?.focus()
        returning.current = false
      }
      changeRef.current(false)
    }
    // the content can change size while open, e.g. once it has loaded
    const resize = new ResizeObserver(place)
    resize.observe(el)
    // while the event goes down, before the listeners of what the card sits in
    document.addEventListener('keydown', onKey, true)
    const unfollow = followAnchor(place)
    return () => {
      resize.disconnect()
      document.removeEventListener('keydown', onKey, true)
      unfollow()
      if (el.matches(':popover-open')) el.hidePopover()
    }
  }, [open, side, place, trigger])

  const onPointerEnter = (e: PointerEvent) => {
    if (e.pointerType === 'touch') return
    hovered.current = true
    scheduleOpen()
  }
  const onPointerLeave = () => {
    hovered.current = false
    scheduleClose()
  }
  // a press on the trigger is a click on it: the card gets out of the way
  const onPointerDown = (e: PointerEvent) => {
    if (!card.current?.contains(e.target as Node)) change(false)
  }
  const onFocus = (e: FocusEvent) => {
    if (returning.current) return
    if (card.current?.contains(e.target)) clearTimeout(timer.current)
    // only keyboard focus opens it, not the focus a mouse click leaves behind
    else if (e.target.matches(':focus-visible')) scheduleOpen()
  }
  const onBlur = (e: FocusEvent) => {
    if (!hovered.current && !wrapper.current?.contains(e.relatedTarget)) scheduleClose()
  }

  return (
    <span
      ref={wrapper}
      data-slot='hover-card-trigger'
      data-state={open ? 'open' : 'closed'}
      className={tm('inline-flex w-fit', triggerClassName)}
      onPointerEnter={onPointerEnter}
      onPointerLeave={onPointerLeave}
      onPointerDown={onPointerDown}
      onFocus={onFocus}
      onBlur={onBlur}>
      {children}
      {/* spans, so it can sit in a line of text */}
      <span ref={card} id={id} role='group' popover='manual' data-slot='hover-card' className={tm(panelStyles({ size, radius }), PLAIN, className)} {...rest}>
        <span data-slot='hover-card-body' className={tm(BODY, PAD[size ?? 'md'])}>
          {used && content}
        </span>
        {arrow && <span aria-hidden='true' className={ARROW} />}
      </span>
    </span>
  )
}
HoverCard.displayName = 'HoverCard'

export { HoverCard }

//#endregion

//#region Types

/**
 * The hover card's props, and every attribute of `<span>` for the card.
 */
type Props = Omit<ComponentProps<'span'>, 'content' | 'children'> &
  VariantProps<typeof panelStyles> & {
    /**
     * What the card shows: a picture, a few lines, a link or a button.
     */
    content: ReactNode
    /**
     * The trigger: any element or component, usually a link.
     */
    children: ReactNode
    /**
     * The preferred side; it flips to the opposite side when there is no room.
     */
    side?: Side
    /**
     * How the card lines up with the trigger along that side.
     * Above or below it, `start` is the right edge in right-to-left text.
     */
    align?: 'start' | 'center' | 'end'
    /**
     * Milliseconds the pointer or the keyboard focus rests on the trigger before it opens.
     */
    delay?: number
    /**
     * Milliseconds it stays open once both have left.
     */
    closeDelay?: number
    /**
     * Called with `true` when it opens, the moment to load its content, and `false` when it closes.
     */
    onOpenChange?: (open: boolean) => void
    /**
     * A small arrow pointing at the trigger.
     */
    arrow?: boolean
    /**
     * Turns the card off and leaves the trigger as it is.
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
 * Px between the trigger and the card.
 */
const GAP = 8

/**
 * Undoes what the card would take from the text it sits in.
 */
const PLAIN = 'cursor-auto text-start font-normal whitespace-normal'

//#endregion
