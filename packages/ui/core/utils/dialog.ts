import { type KeyboardEvent, type MouseEvent, type ReactNode, type SyntheticEvent, useCallback, useEffect, useId, useRef, useState } from 'react'
import { lockScroll, unlockScroll } from './scroll-lock'

//#region Types

/**
 * The trigger of a dialog, and how it opens and closes.
 */
export type DialogProps = {
  /**
   * The element that opens it on a click, usually a button.
   * Leave it out to open it with `open` only.
   */
  trigger?: ReactNode
  /**
   * Opens or closes it from outside.
   * Leave it unset to let it keep its own state.
   */
  open?: boolean
  /**
   * Opens it on the first render.
   */
  defaultOpen?: boolean
  /**
   * Called with `true` when it opens and `false` when it closes.
   */
  onOpenChange?: (open: boolean) => void
  /**
   * Classes for the inline wrapper around the trigger.
   */
  triggerClassName?: string
}

/**
 * What {@link useDialog} reads.
 */
type Options = Omit<DialogProps, 'triggerClassName'> & {
  /**
   * `false` keeps it open on Escape and a click on the page; `true` by default.
   */
  dismissible?: boolean
  /**
   * The attribute that makes an element inside close it on a click, such as `data-modal-close`.
   */
  closeAttribute?: string
  /**
   * The keys that open it, as `aria-keyshortcuts` on the trigger.
   */
  keyShortcuts?: string
  /**
   * Called right after it opens.
   */
  opened?: () => void
  /**
   * Called right before it closes.
   */
  closing?: (el: HTMLDialogElement) => void
  /**
   * Called when Escape or a click on the page is turned down, because it isn't `dismissible`.
   */
  refused?: (el: HTMLDialogElement) => void
}

//#endregion

//#region Dialog

/**
 * Runs a native modal `<dialog>` and its trigger.
 * The browser keeps focus inside it, makes the page behind inert and puts focus back on the trigger. This adds the rest:
 * its open state, the page that doesn't scroll behind it, closing on Escape, on a click on the dimmed page and on marked
 * elements inside, and what the trigger tells screen readers.
 *
 * @param options The dialog's props that it reads, and what to do as it opens and closes.
 * @returns The parts of the dialog:
 * - `id`: the dialog's id, for the ids of its parts.
 * - `dialog`: a ref to the element.
 * - `open`: `true` while it is open, else `false`.
 * - `setOpen`: opens or closes it.
 * - `triggerProps`: props for the wrapper around the trigger.
 * - `dialogProps`: props for the `<dialog>`.
 */
export function useDialog(options: Options) {
  const { trigger, open: openProp, defaultOpen = false, onOpenChange, dismissible = true, closeAttribute, keyShortcuts } = options
  const id = useId()
  const wrapper = useRef<HTMLSpanElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const pressedOutside = useRef(false)
  const [openState, setOpenState] = useState(defaultOpen)
  const open = openProp ?? openState

  const setOpen = useCallback(
    (next: boolean) => {
      if (openProp === undefined) setOpenState(next)
      onOpenChange?.(next)
    },
    [openProp, onOpenChange]
  )

  // the effect below reads the latest callbacks, so new ones each render don't run it again
  const latest = useRef(options)
  useEffect(() => {
    latest.current = options
  })

  // opens or closes the dialog to match; while open, the page behind doesn't scroll (see lockScroll)
  useEffect(() => {
    const el = dialog.current
    if (!el) return
    if (open && !el.open) {
      el.showModal()
      latest.current.opened?.()
    } else if (!open && el.open) {
      latest.current.closing?.(el)
      el.close()
    }
    if (!open) return
    lockScroll()
    return unlockScroll
  }, [open])

  // the trigger says what it opens and whether it is open
  useEffect(() => {
    // its own focusable element, else the wrapper, which then acts as a button
    const owner = wrapper.current?.querySelector<HTMLElement>(FOCUSABLE) ?? wrapper.current
    if (!owner || !trigger) return
    const self = owner === wrapper.current
    if (self) {
      owner.tabIndex = 0
      owner.setAttribute('role', 'button')
    }
    owner.setAttribute('aria-haspopup', 'dialog')
    owner.setAttribute('aria-controls', id)
    owner.setAttribute('aria-expanded', String(open))
    if (keyShortcuts) owner.setAttribute('aria-keyshortcuts', keyShortcuts)
    return () => {
      for (const name of ['aria-haspopup', 'aria-controls', 'aria-expanded', 'aria-keyshortcuts']) owner.removeAttribute(name)
      if (self) {
        owner.removeAttribute('tabindex')
        owner.removeAttribute('role')
      }
    }
  }, [id, open, trigger, keyShortcuts])

  const dismiss = () => {
    if (dismissible) setOpen(false)
    else if (dialog.current) options.refused?.(dialog.current)
  }

  // Escape: the browser fires `cancel` on the top dialog only
  const onCancel = (e: SyntheticEvent) => {
    // React passes `cancel` and `close` up through nested dialogs; only this one's own count
    if (e.target !== dialog.current) return
    e.preventDefault()
    dismiss()
  }
  // closed some other way, e.g. a `<form method='dialog'>` inside it
  const onClose = (e: SyntheticEvent) => {
    if (e.target === dialog.current && open) setOpen(false)
  }

  // a press that starts inside and ends on the page (selecting text, say) isn't a click outside
  const onPointerDown = (e: MouseEvent) => {
    pressedOutside.current = e.target === dialog.current
  }
  const onClick = (e: MouseEvent) => {
    const target = e.target as HTMLElement
    // a click on the dimmed page lands on the dialog itself, outside the panel
    if (target === dialog.current) {
      if (pressedOutside.current) dismiss()
      return
    }
    if (closeAttribute && target.closest(`[${closeAttribute}]`)?.closest('dialog') === dialog.current) setOpen(false)
  }

  // Enter and Space, for a wrapper that acts as the button itself
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.target !== wrapper.current || (e.key !== 'Enter' && e.key !== ' ')) return
    e.preventDefault()
    setOpen(true)
  }

  return {
    id,
    dialog,
    open,
    setOpen,
    triggerProps: { ref: wrapper, onClick: () => setOpen(true), onKeyDown },
    dialogProps: { ref: dialog, id, onCancel, onClose, onPointerDown, onClick },
  }
}

//#endregion

//#region Helpers

/**
 * What can take focus, to find the trigger's own control.
 */
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

//#endregion
