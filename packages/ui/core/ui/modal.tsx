'use client'

import { type ComponentProps, type FC, type ReactNode, useEffect, useRef } from 'react'
import { Button } from './button'
import { type DialogProps, useDialog } from '../utils/dialog'
import { useRadius, useSize } from '../utils/theme'
import { tm, cva, type VariantProps } from '../utils/tw-merge'

//#region Component

/**
 * // core/ui/modal.tsx
 * Figma source: → Modal;
 *
 * A window in the middle of the screen over a dimmed page: for a short form, a confirmation or
 * a detail that needs an answer before going on. Built on the native modal `<dialog>`, so the
 * browser keeps focus inside it, makes the page behind inert, closes it on Escape and puts
 * focus back on the trigger. Modals opened from a modal stack, and Escape closes the top one.
 *
 * It closes on Escape, on a click on the dimmed page, on its close button and on any element
 * inside marked `data-modal-close`. With `dismissible={false}` only its own buttons close it,
 * it becomes an `alertdialog`, and Escape or a click outside makes it pulse once instead.
 *
 * @param props The trigger, the content, how it opens and closes, and the look.
 * @returns The trigger and the modal.
 */
const Modal: FC<Props> = ({ trigger, children, title, description, footer, open: openProp, defaultOpen, onOpenChange, size, radius, closeButton = true, closeLabel = 'Close', dismissible = true, className, triggerClassName, ...rest }) => {
  size = useSize(size)
  radius = useRadius(radius, 'lg')
  const { id, dialog, open, triggerProps, dialogProps } = useDialog({
    trigger,
    open: openProp,
    defaultOpen,
    onOpenChange,
    dismissible,
    closeAttribute: 'data-modal-close',
    // a modal that can't be dismissed answers with one short pulse
    refused: (el) => {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
      el.animate([{ scale: 1 }, { scale: 1.02 }, { scale: 1 }], { duration: 220, easing: 'cubic-bezier(.2,.8,.2,1)' })
    },
  })

  const body = useRef<HTMLDivElement>(null)
  // when the body is longer than the window, lines under the header and above the footer mark where it scrolls
  useEffect(() => {
    const el = body.current
    const panel = dialog.current
    if (!open || !el || !panel) return
    const check = () => panel.toggleAttribute('data-overflow', el.scrollHeight > el.clientHeight + 1)
    const observer = new ResizeObserver(check)
    observer.observe(el)
    for (const child of el.children) observer.observe(child)
    check()
    return () => observer.disconnect()
  }, [dialog, open])

  const pad = PAD[size ?? 'md']
  const header = Boolean(title || description || closeButton)

  return (
    <>
      {trigger && (
        <span {...triggerProps} data-slot='modal-trigger' className={tm('inline-flex w-fit', triggerClassName)}>
          {trigger}
        </span>
      )}
      <dialog
        {...dialogProps}
        data-slot='modal'
        role={dismissible ? undefined : 'alertdialog'}
        aria-labelledby={title ? `${id}-title` : undefined}
        aria-describedby={description ? `${id}-description` : undefined}
        className={tm(styles({ size, radius }), className)}
        {...rest}>
        <div data-slot='modal-panel' className='flex max-h-[inherit] flex-col'>
          {header && (
            <div data-slot='modal-header' className={tm('flex shrink-0 items-start gap-3 border-b border-transparent transition-colors in-data-overflow:border-border', pad.x, pad.top, pad.under)}>
              <DialogHeading id={id} title={title} description={description} size={size} closeButton={closeButton} closeLabel={closeLabel} closeAttribute='data-modal-close' />
            </div>
          )}
          <div ref={body} data-slot='modal-body' className={tm('min-h-0 flex-1 overflow-y-auto overscroll-contain scrollbar-thin text-base text-foreground-primary', pad.x, !header && pad.top, !footer && pad.bottom, 'in-data-overflow:py-4')}>
            {children}
          </div>
          {footer && (
            <div data-slot='modal-footer' className={tm('flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-transparent transition-colors in-data-overflow:border-border', pad.x, pad.over, pad.bottom)}>
              {footer}
            </div>
          )}
        </div>
      </dialog>
    </>
  )
}
Modal.displayName = 'Modal'

export { Modal }

//#endregion

//#region Heading

/**
 * The title, the line under it and the × button, for the top of a modal or a drawer.
 * It draws no box of its own: put it in a flex row.
 *
 * @param props The dialog's id, the texts, the size, and the close button.
 * @returns The texts, and the button if there is one.
 */
export const DialogHeading = ({ id, title, description, size, closeButton, closeLabel = 'Close', closeAttribute }: HeadingProps) => (
  <>
    <div className='flex min-w-0 flex-1 flex-col gap-1'>
      {title && (
        <h2 id={`${id}-title`} className={tm('font-semibold text-foreground-primary', TITLE[size ?? 'md'])}>
          {title}
        </h2>
      )}
      {description && (
        <p id={`${id}-description`} className='text-base text-foreground-muted'>
          {description}
        </p>
      )}
    </div>
    {closeButton && <Button aria-label={closeLabel} variant='ghost' state='neutral' size='md' prefix={<CloseIcon />} className={CLOSE} {...{ [closeAttribute]: true }} />}
  </>
)

//#endregion

//#region Types

/**
 * What a modal or a drawer holds.
 */
export type DialogContent = {
  /**
   * The content, which scrolls when it is too tall.
   */
  children?: ReactNode
  /**
   * A heading, which also names it for screen readers.
   * Without one, pass `aria-label`.
   */
  title?: ReactNode
  /**
   * A line under the title, read out when it opens.
   */
  description?: ReactNode
  /**
   * Actions at the bottom, such as Cancel and Save.
   */
  footer?: ReactNode
  /**
   * The × button in the header; on by default.
   */
  closeButton?: boolean
  /**
   * The close button's name for screen readers.
   */
  closeLabel?: string
}

/**
 * The props of {@link DialogHeading}.
 */
type HeadingProps = Pick<DialogContent, 'title' | 'description' | 'closeButton' | 'closeLabel'> & {
  /**
   * The dialog's id, which the ids of its title and description are made from.
   */
  id: string
  /**
   * The dialog's size, which sets the title's.
   */
  size?: 'sm' | 'md' | 'lg' | null
  /**
   * The attribute that makes the × close the dialog.
   */
  closeAttribute: `data-${string}`
}

/**
 * The modal's props, and every attribute of `<dialog>`.
 */
type Props = Omit<ComponentProps<'dialog'>, 'title' | 'open'> &
  VariantProps<typeof styles> &
  DialogProps &
  DialogContent & {
    /**
     * `false` keeps it open on Escape and a click on the page, and makes it an `alertdialog`: only its own buttons close it.
     */
    dismissible?: boolean
  }

//#endregion

//#region Constants

/**
 * The padding of the header, the body and the footer, by size.
 * The header and footer sit close to the body; when it scrolls, `in-data-overflow:py-4` gives it room from the lines.
 */
const PAD = {
  sm: { x: 'px-4', top: 'pt-4', bottom: 'pb-4', under: 'pb-3', over: 'pt-3' },
  md: { x: 'px-5', top: 'pt-5', bottom: 'pb-5', under: 'pb-4', over: 'pt-4' },
  lg: { x: 'px-6', top: 'pt-6', bottom: 'pb-6', under: 'pb-5', over: 'pt-5' },
}

/**
 * The title's text size, by size.
 */
const TITLE = { sm: 'text-base', md: 'text-lg', lg: 'text-xl' }

//#endregion

//#region Styles

/**
 * What the close button changes on Button: muted until hovered, and pulled towards the corner.
 */
const CLOSE = '-me-1.5 -mt-0.5 shrink-0 text-foreground-muted hover:text-foreground-primary'

/**
 * Opens over 200ms: it rises 8px and grows from 96% while it fades in, on a curve that starts at
 * once and lands softly. Closes in 120ms, fading and shrinking slightly, accelerating away. The page
 * behind dims over the same time. Reduced motion: it only fades.
 */
const styles = cva(
  [
    // centred by the dialog's own `margin: auto`; never closer than 16px to the window's edges
    'fixed inset-0 m-auto h-fit max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] overflow-hidden border border-border bg-surface p-0 text-foreground-primary shadow-xl outline-none',
    'opacity-0 open:opacity-100 starting:open:opacity-0',
    'motion-safe:translate-y-1 motion-safe:scale-[.98] motion-safe:open:translate-y-0 motion-safe:open:scale-100 motion-safe:starting:open:translate-y-2 motion-safe:starting:open:scale-[.96]',
    'transition-[opacity,translate,scale,display,overlay] transition-discrete duration-120 ease-in open:duration-200 open:ease-[cubic-bezier(.22,1,.36,1)]',
    'backdrop:bg-black/40 backdrop:opacity-0 backdrop:transition-[opacity,display,overlay] backdrop:transition-discrete backdrop:duration-120',
    'open:backdrop:opacity-100 open:backdrop:duration-200 starting:open:backdrop:opacity-0 dark:backdrop:bg-black/60',
  ],
  {
    variants: {
      size: { sm: 'max-w-sm', md: 'max-w-lg', lg: 'max-w-2xl' },
      radius: { none: 'rounded-none', sm: 'rounded-sm', md: 'rounded-md', lg: 'rounded-xl' },
    },
    defaultVariants: { size: 'md', radius: 'sm' },
  }
)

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
