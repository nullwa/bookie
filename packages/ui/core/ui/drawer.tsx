'use client'

import { type ComponentProps, type FC, type PointerEvent, useRef } from 'react'
import { DialogHeading, type DialogContent } from './modal'
import { type DialogProps, useDialog } from '../utils/dialog'
import { useRadius, useSize } from '../utils/theme'
import { tm, cva, type VariantProps } from '../utils/tw-merge'

//#region Component

/**
 * // core/ui/drawer.tsx
 * Figma source: → Drawer;
 *
 * A panel that slides in from an edge of the window over a dimmed page: for details, filters,
 * a form or a cart, without leaving the page. Built on the native modal `<dialog>`, so the
 * browser keeps focus inside it, makes the page behind inert, closes it on Escape and puts
 * focus back on the trigger.
 *
 * It closes on Escape, on a click on the dimmed page, on its close button, on any element inside
 * marked `data-drawer-close`, and when its header or handle is dragged toward its edge.
 *
 * @param props The trigger, the content, the edge, how it opens and closes, and the look.
 * @returns The trigger and the drawer.
 */
const Drawer: FC<Props> = ({ trigger, children, title, description, footer, open, defaultOpen, onOpenChange, side = 'right', size, radius, closeButton = true, closeLabel = 'Close', dismissible = true, className, triggerClassName, ...rest }) => {
  size = useSize(size)
  radius = useRadius(radius, 'lg')
  const { id, dialog, setOpen, triggerProps, dialogProps } = useDialog({
    trigger,
    open,
    defaultOpen,
    onOpenChange,
    dismissible,
    closeAttribute: 'data-drawer-close',
    // after a drag it slides out from where the finger left it
    closing: (el) => {
      el.style.transition = ''
      el.style.translate = ''
    },
  })

  // ─── dragging the header or handle toward the edge closes it ──────────────────
  const drag = useRef<{ start: number; at: number; time: number; size: number; sign: number; moved: boolean } | null>(null)
  const axis = side === 'top' || side === 'bottom' ? 'y' : 'x'
  // +1 when closing moves toward larger x or y (right, bottom), -1 toward smaller (left, top); `start` and `end` follow the text direction
  const signOf = (el: HTMLElement) => {
    if (side === 'right' || side === 'bottom') return 1
    if (side === 'left' || side === 'top') return -1
    const rtl = getComputedStyle(el).direction === 'rtl'
    return (side === 'end') !== rtl ? 1 : -1
  }
  const offset = (e: PointerEvent) => (axis === 'x' ? e.clientX : e.clientY)

  const onDragStart = (e: PointerEvent) => {
    const el = dialog.current
    if (!el || !dismissible || e.button !== 0 || (e.target as Element).closest('button, a, input, select, textarea, [role=button]')) return
    const rect = el.getBoundingClientRect()
    drag.current = { start: offset(e), at: offset(e), time: e.timeStamp, size: axis === 'x' ? rect.width : rect.height, sign: signOf(el), moved: false }
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  }
  const onDragMove = (e: PointerEvent) => {
    const d = drag.current
    const el = dialog.current
    if (!d || !el) return
    const { sign } = d
    const delta = (offset(e) - d.start) * sign
    if (!d.moved && Math.abs(delta) < 4) return
    d.moved = true
    d.at = offset(e)
    d.time = e.timeStamp
    // toward the edge it follows the finger; away from it, it resists
    const moved = delta > 0 ? delta : delta / 6
    el.style.transition = 'none'
    el.style.translate = axis === 'x' ? `${moved * sign}px 0` : `0 ${moved * sign}px`
  }
  const onDragEnd = (e: PointerEvent) => {
    const d = drag.current
    const el = dialog.current
    if (!d || !el) return
    drag.current = null
    if (!d.moved) return
    const { sign } = d
    const delta = (offset(e) - d.start) * sign
    const speed = ((offset(e) - d.at) * sign) / Math.max(1, e.timeStamp - d.time)
    // past a third of its size, or flicked toward the edge: it closes from where it is; else it springs back
    if (delta > d.size / 3 || speed > 0.5) return setOpen(false)
    el.style.transition = ''
    el.style.translate = ''
  }
  const dragProps = { onPointerDown: onDragStart, onPointerMove: onDragMove, onPointerUp: onDragEnd, onPointerCancel: onDragEnd }

  const edge = side === 'top' || side === 'bottom'
  const pad = PAD[size ?? 'md']

  return (
    <>
      {trigger && (
        <span {...triggerProps} data-slot='drawer-trigger' className={tm('inline-flex w-fit', triggerClassName)}>
          {trigger}
        </span>
      )}
      <dialog
        {...dialogProps}
        data-slot='drawer'
        data-side={side}
        aria-labelledby={title ? `${id}-title` : undefined}
        aria-describedby={description ? `${id}-description` : undefined}
        className={tm(styles({ side, size }), corner(side, radius), className)}
        {...rest}>
        <div data-slot='drawer-panel' className='flex h-full max-h-[inherit] flex-col'>
          {edge && (
            // the handle: a grip to drag, at the panel's free edge
            <div aria-hidden='true' {...dragProps} className={tm('flex shrink-0 cursor-grab touch-none justify-center pt-2 active:cursor-grabbing', side === 'top' && 'order-last pt-0 pb-2')}>
              <span className='h-1 w-10 rounded-full bg-border' />
            </div>
          )}
          {(title || description || closeButton) && (
            <div data-slot='drawer-header' {...dragProps} className={tm('flex shrink-0 touch-none items-start gap-3 border-b border-border', pad, edge && 'pt-2')}>
              <DialogHeading id={id} title={title} description={description} size={size} closeButton={closeButton} closeLabel={closeLabel} closeAttribute='data-drawer-close' />
            </div>
          )}
          <div data-slot='drawer-body' className={tm('min-h-0 flex-1 overflow-y-auto overscroll-contain scrollbar-thin text-base text-foreground-primary', pad)}>
            {children}
          </div>
          {footer && (
            <div data-slot='drawer-footer' className={tm('flex shrink-0 items-center justify-end gap-2 border-t border-border', pad)}>
              {footer}
            </div>
          )}
        </div>
      </dialog>
    </>
  )
}
Drawer.displayName = 'Drawer'

export { Drawer }

//#endregion

//#region Types

/**
 * The edge a drawer slides in from.
 */
type Side = 'top' | 'right' | 'bottom' | 'left' | 'start' | 'end'

/**
 * How round the corners on its free edge are.
 */
type Radius = 'none' | 'sm' | 'md' | 'lg'

/**
 * The drawer's props, and every attribute of `<dialog>`.
 */
type Props = Omit<ComponentProps<'dialog'>, 'title' | 'open'> &
  VariantProps<typeof styles> &
  DialogProps &
  DialogContent & {
    /**
     * The edge of the window it slides in from; `start` and `end` follow the reading direction, so they swap in right-to-left pages.
     */
    side?: Side
    /**
     * Rounds the corners on its free edge.
     */
    radius?: Radius
    /**
     * `false` keeps it open on Escape, a click on the page and a drag: only its own buttons close it.
     */
    dismissible?: boolean
  }

//#endregion

//#region Constants

/**
 * The padding of the header, the body and the footer, by size.
 */
const PAD = { sm: 'px-4 py-3', md: 'px-5 py-4', lg: 'px-6 py-5' }

/**
 * The rounded corners, by edge and radius.
 */
const CORNERS: Record<Side, Record<Radius, string>> = {
  right: { none: 'rounded-none', sm: 'rounded-l-sm', md: 'rounded-l-md', lg: 'rounded-l-xl' },
  left: { none: 'rounded-none', sm: 'rounded-r-sm', md: 'rounded-r-md', lg: 'rounded-r-xl' },
  end: { none: 'rounded-none', sm: 'rounded-s-sm', md: 'rounded-s-md', lg: 'rounded-s-xl' },
  start: { none: 'rounded-none', sm: 'rounded-e-sm', md: 'rounded-e-md', lg: 'rounded-e-xl' },
  bottom: { none: 'rounded-none', sm: 'rounded-t-sm', md: 'rounded-t-md', lg: 'rounded-t-xl' },
  top: { none: 'rounded-none', sm: 'rounded-b-sm', md: 'rounded-b-md', lg: 'rounded-b-xl' },
}

//#endregion

//#region Styles

/**
 * Slides in over 300ms on a curve that starts at once and lands softly, and slides out in 200ms,
 * accelerating away. The page behind dims over the same time. Reduced motion: it fades.
 */
const styles = cva(
  [
    // the dialog's own margin and size limits would centre it; it is pinned to its edge instead
    'fixed m-0 max-h-none max-w-none overflow-hidden border-border bg-surface p-0 text-foreground-primary shadow-xl outline-none',
    'transition-[translate,opacity,display,overlay] transition-discrete duration-200 ease-in open:duration-300 open:ease-[cubic-bezier(.22,1,.36,1)]',
    'motion-reduce:opacity-0 motion-reduce:open:opacity-100 motion-reduce:starting:open:opacity-0',
    'backdrop:bg-black/40 backdrop:opacity-0 backdrop:transition-[opacity,display,overlay] backdrop:transition-discrete backdrop:duration-200',
    'open:backdrop:opacity-100 open:backdrop:duration-300 starting:open:backdrop:opacity-0 dark:backdrop:bg-black/60',
  ],
  {
    variants: {
      side: {
        right: 'inset-y-0 right-0 left-auto h-dvh max-h-dvh border-l motion-safe:translate-x-full motion-safe:open:translate-x-0 motion-safe:starting:open:translate-x-full',
        left: 'inset-y-0 left-0 right-auto h-dvh max-h-dvh border-r motion-safe:-translate-x-full motion-safe:open:translate-x-0 motion-safe:starting:open:-translate-x-full',
        bottom: 'inset-x-0 bottom-0 top-auto h-auto w-full border-t motion-safe:translate-y-full motion-safe:open:translate-y-0 motion-safe:starting:open:translate-y-full',
        top: 'inset-x-0 top-0 bottom-auto h-auto w-full border-b motion-safe:-translate-y-full motion-safe:open:translate-y-0 motion-safe:starting:open:-translate-y-full',
        // the reading direction's edges: `end` is the right in English and the left in Arabic; `--out` is where it slides off to
        end: 'inset-y-0 inset-e-0 inset-s-auto h-dvh max-h-dvh border-s [--out:100%] rtl:[--out:-100%] motion-safe:translate-x-(--out) motion-safe:open:translate-x-0 motion-safe:starting:open:translate-x-(--out)',
        start: 'inset-y-0 inset-s-0 inset-e-auto h-dvh max-h-dvh border-e [--out:-100%] rtl:[--out:100%] motion-safe:translate-x-(--out) motion-safe:open:translate-x-0 motion-safe:starting:open:translate-x-(--out)',
      },
      size: { sm: null, md: null, lg: null },
    },
    compoundVariants: [
      // beside the page: a width, never wider than the window less a strip of page to click
      { side: ['left', 'right', 'start', 'end'], size: 'sm', class: 'w-80 max-w-[calc(100vw-3rem)]' },
      { side: ['left', 'right', 'start', 'end'], size: 'md', class: 'w-96 max-w-[calc(100vw-3rem)]' },
      { side: ['left', 'right', 'start', 'end'], size: 'lg', class: 'w-lg max-w-[calc(100vw-3rem)]' },
      // above or below: as tall as its content, up to a share of the window
      { side: ['top', 'bottom'], size: 'sm', class: 'max-h-[40dvh]' },
      { side: ['top', 'bottom'], size: 'md', class: 'max-h-[60dvh]' },
      { side: ['top', 'bottom'], size: 'lg', class: 'max-h-[85dvh]' },
    ],
    defaultVariants: { side: 'right', size: 'md' },
  }
)

//#endregion

//#region Helpers

/**
 * Rounds only the corners away from the edge it is attached to.
 *
 * @param side The edge.
 * @param radius How round they are.
 * @returns The classes.
 */
const corner = (side: Side, radius: Radius) => CORNERS[side][radius]

//#endregion
