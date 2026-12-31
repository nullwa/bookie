'use client'

import { type ComponentProps, type FC, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode, useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { Separator } from './separator'
import { EDGE, moveTo, placeBeside, windowSize } from '../utils/position'
import { useRadius, useSize } from '../utils/theme'
import { tm, cva, type VariantProps } from '../utils/tw-merge'

//#region Components

/**
 * // core/ui/context-menu.tsx
 * Figma source: → Context Menu;
 *
 * A menu of actions that opens where the pointer right-clicks inside an area, in place of the
 * browser's own menu. It also opens from the keyboard (the Menu key or Shift + F10) under the
 * focused element, and from a long press on touch screens. Items are plain data, as in Select's
 * menu: a label, an icon, a shortcut, a group, a link, a check mark, or a submenu of more items.
 *
 * The menu is a popover in the browser's top layer, so no `overflow` or `z-index` can clip it.
 * It opens to the left or upward when there is no room, and follows the ARIA menu pattern:
 * arrow keys, Home/End, typing to jump, Enter, Escape, and arrow right/left for submenus.
 *
 * @param props The items, what runs them, the area, the look, and every attribute of `<div>` for the menu.
 * @returns The area, with its menu.
 */
const ContextMenu: FC<Props> = ({ items, onAction, children, disabled, size, radius, className, triggerClassName, 'aria-label': ariaLabel = 'Actions', ...rest }) => {
  size = useSize(size)
  radius = useRadius(radius)
  const wrapper = useRef<HTMLDivElement>(null)
  const [at, setAt] = useState<Anchor | null>(null)
  // the value of the item whose submenu is open, one per level
  const [path, setPath] = useState<string[]>([])
  // where focus was before the menu opened, to go back to
  const restore = useRef<HTMLElement | null>(null)
  const lastPointer = useRef(0)
  const press = useRef<{ timer: ReturnType<typeof setTimeout>; x: number; y: number }>(undefined)
  const swallowClick = useRef(false)

  const close = useCallback((refocus: boolean) => {
    setAt(null)
    setPath([])
    if (refocus && restore.current?.isConnected) restore.current.focus({ preventScroll: true })
  }, [])

  const openAt = (x: number, y: number, keyboard: boolean) => {
    if (disabled) return
    const active = document.activeElement as HTMLElement | null
    if (!active?.closest('[data-slot=context-menu]')) restore.current = active
    setPath([])
    setAt({ x, y, keyboard, key: Date.now() })
  }

  const activate = useCallback(
    (item: ContextMenuItem) => {
      item.onSelect?.()
      onAction?.(item.value)
      // a link navigates by itself; focus has nowhere useful to go back to
      close(!item.href)
    },
    [onAction, close]
  )

  const onContextMenu = (e: MouseEvent) => {
    // inside the open menu: no second menu, no browser menu
    if ((e.target as Element).closest('[data-slot=context-menu]')) return e.preventDefault()
    // Shift + right-click keeps the browser's own menu, e.g. to copy or inspect
    const keyboard = Date.now() - lastPointer.current > 1000
    if (disabled || (e.shiftKey && !keyboard)) return
    e.preventDefault()
    if (keyboard) {
      // the Menu key or Shift + F10: under the focused element
      const r = (e.target as Element).getBoundingClientRect()
      openAt(r.left, r.bottom, true)
    } else openAt(e.clientX, e.clientY, false)
  }

  // touch: a long press opens it where the finger is (iOS fires no contextmenu event)
  const cancelPress = () => {
    clearTimeout(press.current?.timer)
    press.current = undefined
  }
  const onPointerDown = (e: PointerEvent) => {
    if ((e.target as Element).closest('[data-slot=context-menu]')) return
    lastPointer.current = Date.now()
    if (e.pointerType !== 'touch' || disabled) return
    const { clientX: x, clientY: y } = e
    cancelPress()
    press.current = {
      x,
      y,
      timer: setTimeout(() => {
        swallowClick.current = true
        openAt(x, y, false)
      }, LONG_PRESS),
    }
  }
  const onPointerMove = (e: PointerEvent) => {
    const p = press.current
    if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 10) cancelPress()
  }
  // the tap that ends a long press isn't a click on what is under the finger
  const onClickCapture = (e: MouseEvent) => {
    if (!swallowClick.current) return
    swallowClick.current = false
    e.preventDefault()
    e.stopPropagation()
  }

  // while open: a press outside, Tab, scrolling, resizing or leaving the window closes it
  useEffect(() => {
    if (!at) return
    const inside = (t: EventTarget | null) => t instanceof Node && !!wrapper.current?.querySelector('[data-slot=context-menu]')?.contains(t)
    const onDown = (e: globalThis.PointerEvent) => !inside(e.target) && close(false)
    const onScroll = (e: Event) => !inside(e.target) && close(false)
    const onLeave = () => close(false)
    document.addEventListener('pointerdown', onDown, true)
    window.addEventListener('scroll', onScroll, true)
    window.addEventListener('resize', onLeave)
    window.addEventListener('blur', onLeave)
    return () => {
      document.removeEventListener('pointerdown', onDown, true)
      window.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('resize', onLeave)
      window.removeEventListener('blur', onLeave)
    }
  }, [at, close])

  useEffect(() => () => cancelPress(), [])
  useEffect(() => {
    if (disabled) close(false)
  }, [disabled, close])

  // at the pointer; to the left of it or above it when there is no room
  const placeRoot = useCallback(
    (el: HTMLElement) => {
      if (!at) return
      const b = el.getBoundingClientRect()
      const view = windowSize()
      moveTo(el, at.x + b.width > view.width - EDGE ? at.x - b.width : at.x, at.y + b.height > view.height - EDGE ? at.y - b.height : at.y)
    },
    [at]
  )

  const hoverTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const typed = useRef({ text: '', at: 0 })
  const focusSub = useRef(false)
  const shared: Shared = { size: size ?? 'md', radius, path, setPath, activate, close, hoverTimer, typed, focusSub }

  return (
    <div
      ref={wrapper}
      data-slot='context-menu-trigger'
      data-state={at ? 'open' : 'closed'}
      className={tm('[-webkit-touch-callout:none]', triggerClassName)}
      onContextMenu={onContextMenu}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={cancelPress}
      onPointerCancel={cancelPress}
      onClickCapture={onClickCapture}>
      {children}
      <Panel items={items} depth={0} open={!!at} openKey={at?.key} focusFirst={!!at?.keyboard} place={placeRoot} shared={shared} aria-label={ariaLabel} className={className} {...rest} />
    </div>
  )
}
ContextMenu.displayName = 'ContextMenu'

export { ContextMenu }

/**
 * One level of the menu: the root, or a submenu beside the item that opened it.
 *
 * @param props The items, its depth, whether it is open, where it goes, and what the levels share.
 * @returns The panel, with the open submenu inside it.
 */
const Panel: FC<PanelProps> = ({ items, depth, open, openKey, focusFirst, place, shared, className, ...rest }) => {
  const { size, radius, path, setPath, activate, close, hoverTimer, typed, focusSub } = shared
  const id = useId()
  const panel = useRef<HTMLDivElement>(null)
  const itemId = (value: string) => `${id}-${value}`
  const checks = items.some((i) => i.checked !== undefined)

  // read when opening, so a new function each render doesn't move the panel or its focus again
  const placeRef = useRef(place)
  placeRef.current = place

  useLayoutEffect(() => {
    const el = panel.current
    if (!el) return
    if (!open) {
      if (el.matches(':popover-open')) el.hidePopover()
      return
    }
    if (!el.matches(':popover-open')) el.showPopover()
    placeRef.current(el)
    // from the keyboard the first item takes focus; the root opened by the pointer focuses itself, so the keys work at once;
    // a submenu opened by the pointer leaves focus on the item that opened it
    const first = focusFirst ? enabled(el)[0] : undefined
    if (first) first.focus({ preventScroll: true })
    else if (depth === 0) el.focus({ preventScroll: true })
  }, [open, openKey, focusFirst, depth])

  const openSub = (item: ContextMenuItem, withFocus: boolean) => {
    focusSub.current = withFocus
    setPath((p) => [...p.slice(0, depth), item.value])
  }
  // closes this panel's open submenu, if any
  const closeSub = () => setPath((p) => p.slice(0, depth))

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const el = panel.current
    // keys pressed in a submenu bubble through this panel in the DOM: each panel handles its own
    if (!el || (e.target as Element).closest('[role=menu]') !== el) return
    const list = enabled(el)
    const current = list.indexOf(document.activeElement as HTMLElement)
    const go = (i: number) => list[(i + list.length) % list.length]?.focus()
    const active = document.activeElement as HTMLElement
    const item = items.find((i) => itemId(i.value) === active.id)

    // moving to another item from the keyboard closes the submenu that was open beside it
    if (['ArrowDown', 'ArrowUp', 'Home', 'End', 'PageUp', 'PageDown'].includes(e.key) && path.length > depth) closeSub()

    // in right-to-left text submenus open to the left, so the two arrows swap
    const rtl = getComputedStyle(el).direction === 'rtl'
    const forward = rtl ? 'ArrowLeft' : 'ArrowRight'
    const back = rtl ? 'ArrowRight' : 'ArrowLeft'

    switch (e.key) {
      case 'ArrowDown':
        go(current + 1)
        break
      case 'ArrowUp':
        go(current < 0 ? -1 : current - 1)
        break
      case 'Home':
      case 'PageUp':
        go(0)
        break
      case 'End':
      case 'PageDown':
        go(-1)
        break
      case forward:
        if (item?.items && !item.disabled) openSub(item, true)
        break
      case back:
      case 'Escape':
        // closes the menu only, not a dialog it sits in
        if (e.key === 'Escape') e.preventDefault()
        if (depth > 0) {
          // back to the item that opened this submenu
          const opener = el.parentElement?.querySelector<HTMLElement>(':scope > [role^=menuitem]')
          setPath((p) => p.slice(0, depth - 1))
          opener?.focus()
        } else if (e.key === 'Escape') close(true)
        break
      case 'Enter':
      case ' ':
        if (current >= 0) active.click()
        break
      case 'Tab':
        close(true)
        break
      default:
        // typing jumps to the next item that starts with what was typed
        if (e.key.length !== 1 || e.ctrlKey || e.metaKey || e.altKey) return
        typed.current = { text: (Date.now() - typed.current.at < 500 ? typed.current.text : '') + e.key.toLowerCase(), at: Date.now() }
        const q = typed.current.text
        const from = q.length === 1 ? current + 1 : Math.max(current, 0)
        const order = [...list.slice(from), ...list.slice(0, from)]
        order.find((n) => n.textContent?.trim().toLowerCase().startsWith(q))?.focus()
    }
    e.preventDefault()
    e.stopPropagation()
  }

  const onItemClick = (e: MouseEvent, item: ContextMenuItem) => {
    if (item.disabled) return e.preventDefault()
    if (item.items) return openSub(item, e.detail === 0)
    activate(item)
  }

  // the pointer highlights what it rests on; a submenu opens or closes after a short rest, so crossing to it diagonally works
  const onItemEnter = (e: PointerEvent, item: ContextMenuItem) => {
    if (e.pointerType === 'touch') return
    ;(e.currentTarget as HTMLElement).focus({ preventScroll: true })
    clearTimeout(hoverTimer.current)
    hoverTimer.current = setTimeout(() => (item.items && !item.disabled ? openSub(item, false) : closeSub()), HOVER_DELAY)
  }

  return (
    <div
      ref={panel}
      role='menu'
      popover='manual'
      tabIndex={-1}
      data-slot='context-menu'
      data-depth={depth}
      onKeyDown={onKeyDown}
      onContextMenu={(e) => e.preventDefault()}
      onPointerEnter={() => depth > 0 && clearTimeout(hoverTimer.current)}
      className={tm(menu({ radius }), className)}
      {...rest}>
      {items.map((item, i) => {
        const prev = items[i - 1]
        const sub = path[depth] === item.value && item.items
        const role = item.checked !== undefined ? 'menuitemcheckbox' : 'menuitem'
        const content = (
          <>
            {checks && <span className='flex h-lh w-4 shrink-0 items-center justify-center'>{item.checked && <Check />}</span>}
            {item.prefix && <span className={tm('flex h-lh shrink-0 items-center', item.destructive ? 'text-current' : 'text-foreground-muted')}>{item.prefix}</span>}
            <span className='min-w-0 flex-1 truncate'>{item.label}</span>
            {item.suffix && <span className='flex h-lh shrink-0 items-center ps-3 text-sm text-foreground-muted'>{item.suffix}</span>}
            {item.items && (
              <span className='flex h-lh shrink-0 items-center text-foreground-muted'>
                <Chevron />
              </span>
            )}
          </>
        )
        const common = {
          'id': itemId(item.value),
          role,
          'tabIndex': -1,
          'aria-checked': item.checked === undefined ? undefined : item.checked,
          'aria-disabled': item.disabled || undefined,
          'aria-haspopup': item.items ? ('menu' as const) : undefined,
          'aria-expanded': item.items ? !!sub : undefined,
          'aria-controls': sub ? `${itemId(item.value)}-menu` : undefined,
          'data-open': sub ? '' : undefined,
          'onPointerEnter': (e: PointerEvent) => onItemEnter(e, item),
          'onClick': (e: MouseEvent) => onItemClick(e, item),
          'className': itemStyles({ size, radius, destructive: !!item.destructive }),
        }
        return (
          <div key={item.value} role='none' className='contents'>
            {/* a line between groups */}
            {i > 0 && prev.group !== item.group && <Separator decorative={false} className='-mx-1 my-1 w-auto flex-none' />}
            {item.href && !item.disabled && !item.items ?
              <a href={item.href} {...common}>
                {content}
              </a>
            : <button type='button' {...common}>
                {content}
              </button>
            }
            {sub && (
              <Panel id={`${itemId(item.value)}-menu`} aria-labelledby={itemId(item.value)} items={item.items!} depth={depth + 1} open focusFirst={focusSub.current} place={(el) => placeSub(el, document.getElementById(itemId(item.value)))} shared={shared} />
            )}
          </div>
        )
      })}
    </div>
  )
}

//#endregion

//#region Types

/**
 * One item of the menu.
 */
export type ContextMenuItem = {
  /**
   * Passed to `onAction`; unique within its menu.
   */
  value: string
  /**
   * The text of the item.
   */
  label: ReactNode
  /**
   * An icon before the label.
   */
  prefix?: ReactNode
  /**
   * Text after the label, usually a keyboard shortcut.
   */
  suffix?: ReactNode
  /**
   * Items with the same group are listed together, with a line between groups.
   */
  group?: string
  /**
   * `true` dims the item and skips it; `false` leaves it usable.
   */
  disabled?: boolean
  /**
   * A link to open.
   */
  href?: string
  /**
   * What the item does; `onAction` on the menu hears every item too.
   */
  onSelect?: () => void
  /**
   * Shown in the error colour, for actions like Delete.
   */
  destructive?: boolean
  /**
   * Makes it a checkbox item, with a check mark while true.
   */
  checked?: boolean
  /**
   * A submenu, opened beside the item.
   */
  items?: ContextMenuItem[]
}

/**
 * The look: the menu's corners.
 */
type Look = VariantProps<typeof menu>

/**
 * The menu's props, and every attribute of `<div>` for its root panel.
 */
type Props = Omit<ComponentProps<'div'>, 'children'> &
  Look & {
    /**
     * What the menu lists.
     */
    items: ContextMenuItem[]
    /**
     * Called with the item's value when an item without a submenu is chosen.
     */
    onAction?: (value: string) => void
    /**
     * The area that opens the menu on a right-click.
     */
    children: ReactNode
    /**
     * Keeps the browser's own menu.
     */
    disabled?: boolean
    /**
     * 12px text in `sm`, 14px in `md` and `lg`.
     */
    size?: 'sm' | 'md' | 'lg'
    /**
     * Classes for the area around `children`, e.g. a height or a dashed border.
     */
    triggerClassName?: string
  }

/**
 * Where the menu opens, and what opened it.
 */
type Anchor = {
  /**
   * Pixels from the window's left edge.
   */
  x: number
  /**
   * Pixels from the window's top edge.
   */
  y: number
  /**
   * `true` when a key opened it, so its first item takes focus; `false` for the pointer.
   */
  keyboard: boolean
  /**
   * A new number each time it opens, so opening it again elsewhere moves it.
   */
  key: number
}

/**
 * What every level of one menu shares.
 */
type Shared = {
  /**
   * The size of the items.
   */
  size: 'sm' | 'md' | 'lg'
  /**
   * The corners.
   */
  radius: NonNullable<Look['radius']>
  /**
   * The value of the item whose submenu is open, one per level.
   */
  path: string[]
  /**
   * Changes which submenus are open.
   */
  setPath: (next: (p: string[]) => string[]) => void
  /**
   * Runs an item and closes the menu.
   */
  activate: (item: ContextMenuItem) => void
  /**
   * Closes the menu; `true` also puts focus back where it was, `false` leaves it.
   */
  close: (refocus: boolean) => void
  /**
   * The wait before a hovered item opens or closes a submenu.
   */
  hoverTimer: { current: ReturnType<typeof setTimeout> | undefined }
  /**
   * What was typed to jump to an item, and when.
   */
  typed: { current: { text: string; at: number } }
  /**
   * `true` when the next submenu takes focus, as from the keyboard; `false` when the pointer opens it.
   */
  focusSub: { current: boolean }
}

/**
 * The props of {@link Panel}, and every attribute of `<div>`.
 */
type PanelProps = Omit<ComponentProps<'div'>, 'children'> & {
  /**
   * What this level lists.
   */
  items: ContextMenuItem[]
  /**
   * How deep it is; `0` for the root.
   */
  depth: number
  /**
   * `true` shows it; `false` hides it.
   */
  open: boolean
  /**
   * Changes each time the menu opens, to place it again.
   */
  openKey?: number
  /**
   * `true` moves focus to the first item; `false` keeps it on the panel or the item that opened it.
   */
  focusFirst: boolean
  /**
   * Puts the panel where it goes.
   */
  place: (el: HTMLElement) => void
  /**
   * What the levels share.
   */
  shared: Shared
}

//#endregion

//#region Constants

/**
 * Ms a finger rests before the menu opens.
 */
const LONG_PRESS = 500

/**
 * Ms the pointer rests on an item before its submenu opens, or another one closes.
 */
const HOVER_DELAY = 150

//#endregion

//#region Styles

/**
 * The panel: Select's list look.
 * It fades in over 100ms and closes at once, like the browser's own menu.
 */
const menu = cva(
  [
    'fixed inset-auto m-0 flex-col min-w-48 max-w-72 max-h-[calc(100vh-16px)] overflow-y-auto scrollbar-thin p-1 outline-none open:flex',
    'border border-border bg-surface text-foreground-primary shadow-lg',
    'opacity-100 transition-opacity duration-100 starting:open:opacity-0 motion-reduce:transition-none',
  ],
  {
    variants: {
      // one step rounder than the items inside it
      radius: { none: 'rounded-none', sm: 'rounded-md', md: 'rounded-lg', lg: 'rounded-xl', rounded: 'rounded-xl' },
    },
    defaultVariants: { radius: 'sm' },
  }
)

/**
 * One item: a row that is tinted while the pointer or the keyboard is on it.
 */
const itemStyles = cva(
  [
    'flex w-full shrink-0 cursor-pointer items-center gap-2 text-start text-foreground-primary no-underline outline-none select-none',
    // the item under the pointer or keyboard is tinted, and so is the one whose submenu is open
    'focus:bg-surface-secondary data-open:bg-surface-secondary',
    'aria-disabled:cursor-not-allowed aria-disabled:opacity-50 aria-disabled:focus:bg-transparent',
  ],
  {
    variants: {
      size: {
        sm: 'px-2 py-1 text-sm [&_svg]:size-3.5',
        md: 'px-2 py-1.5 text-base [&_svg]:size-4',
        lg: 'px-2.5 py-2 text-base [&_svg]:size-4.5',
      },
      radius: { none: 'rounded-none', sm: 'rounded-sm', md: 'rounded-md', lg: 'rounded-lg', rounded: 'rounded-lg' },
      destructive: { true: 'text-error-alt-foreground focus:bg-error-alt', false: null },
    },
    defaultVariants: { size: 'md', radius: 'sm', destructive: false },
  }
)

//#endregion

//#region Helpers

/**
 * Finds the items of one panel that can take focus.
 *
 * @param el The panel.
 * @returns Its items, without the disabled ones and those of its submenus.
 */
const enabled = (el: HTMLElement) => [...el.querySelectorAll<HTMLElement>(':scope > [role=none] > [role^=menuitem]:not([aria-disabled=true])')]

/**
 * Puts a submenu beside the item that opened it.
 * Its first item is level with that item; it goes on the right, or the left in right-to-left text, and flips when
 * there is more room on the other side.
 *
 * @param el The submenu.
 * @param item The item that opened it.
 */
const placeSub = (el: HTMLElement, item: HTMLElement | null) => {
  const parent = item?.closest<HTMLElement>('[role=menu]')
  if (!item || !parent) return
  const { top, bottom } = item.getBoundingClientRect()
  const { left, right } = parent.getBoundingClientRect()
  placeBeside(el, { left, right, top, bottom }, { side: getComputedStyle(parent).direction === 'rtl' ? 'left' : 'right', gap: 2, level: true })
}

/**
 * The check mark of a checked item.
 *
 * @returns The icon.
 */
const Check = () => (
  <svg viewBox='0 0 16 16' fill='none' stroke='currentColor' strokeWidth='1.75' strokeLinecap='round' strokeLinejoin='round' aria-hidden='true' className='size-3.5'>
    <path d='M3.5 8.5l3 3 6-7' />
  </svg>
)

/**
 * The arrow on an item with a submenu.
 *
 * @returns The icon.
 */
const Chevron = () => (
  <svg viewBox='0 0 16 16' fill='none' stroke='currentColor' strokeWidth='1.5' strokeLinecap='round' strokeLinejoin='round' aria-hidden='true' className='size-3.5 rtl:rotate-180'>
    <path d='M6 3.5l4.5 4.5L6 12.5' />
  </svg>
)

//#endregion
