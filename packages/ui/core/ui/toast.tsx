'use client'

import { type FC, type FocusEvent, type KeyboardEvent, type PointerEvent, type ReactNode, memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { useRadius, useSize } from '../utils/theme'
import { tm, cva } from '../utils/tw-merge'

//#region Components

/**
 * // core/ui/toast.tsx
 * Figma source: → Toast;
 *
 * A short message that appears in a corner of the window after something happened (a file saved,
 * an invite sent, a request failed) and goes away on its own. Mount one `<Toaster />` near the root
 * of the app, then call `toast('Saved')` from anywhere. In content rendered on the server, wrap a
 * button in `<ToastTrigger title='Saved'>` instead.
 *
 * Toasts stack: the newest in front, up to two peeking out behind it. Hovering, focusing or tapping
 * the stack fans it out and pauses every timer. A toast can be swiped toward a side or its edge,
 * closed with its × or Escape, and F8 moves focus to the newest one. Calling `toast` again with the
 * same `id` updates that toast in place; `toastPromise` does it for a promise.
 *
 * Built to stay cheap: one store, one listener per page for tab visibility and open modals, one
 * ResizeObserver per stack, memoised toasts that only re-render when their own place changes, CSS
 * `@starting-style` for the entrance, and swipes written straight to the element, not through React.
 *
 * @param props Where toasts appear, how long they stay, and their look.
 * @returns The region that holds every stack.
 */
const Toaster: FC<ToasterProps> = ({
  id,
  position = 'bottom-right',
  duration = 5000,
  visible = 3,
  expand = false,
  variant = 'default',
  size,
  radius,
  closeButton = true,
  closeLabel = 'Close',
  progress = false,
  label = 'Notifications',
  hotkey = 'F8',
  className,
}) => {
  size = useSize(size)
  radius = useRadius(radius, 'lg')
  const all = useSyncExternalStore(subscribe, snapshot, serverSnapshot)
  const hidden = useSyncExternalStore(
    subscribeVisibility,
    () => document.hidden,
    () => false
  )
  const host = useSyncExternalStore(
    subscribeModals,
    () => modalHost,
    () => null
  )
  const root = useRef<HTMLElement>(null)

  // each corner's toasts, oldest first; an empty corner gets the same empty list every time, so it doesn't re-render
  const groups = useMemo(() => {
    const out = {} as Record<Position, Item[]>
    for (const t of all) if ((t.toaster ?? undefined) === id) (out[t.position ?? position] ??= []).push(t)
    return out
  }, [all, id, position])

  // the region lives in the top layer, above the page and popovers; while a modal is open it sits inside the top one
  useLayoutEffect(() => {
    const el = root.current
    if (el?.showPopover && !el.matches(':popover-open')) el.showPopover()
  }, [host])

  // the hotkey moves focus to the newest toast; the first Toaster with one takes it
  useEffect(() => {
    if (!hotkey) return
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== hotkey || e.defaultPrevented) return
      const front = root.current?.querySelector<HTMLElement>('[data-slot=toast][data-front]')
      if (!front) return
      e.preventDefault()
      if (!root.current?.contains(document.activeElement)) returnFocus = document.activeElement as HTMLElement | null
      front.focus()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [hotkey])

  const region = (
    <section
      ref={root}
      popover='manual'
      data-slot='toaster'
      aria-label={hotkey ? `${label} (${hotkey})` : label}
      className={tm('not-prose pointer-events-none fixed inset-0 m-0 size-full max-h-none max-w-none overflow-visible border-0 bg-transparent p-0', className)}>
      {POSITIONS.map((place) => (
        <Stack key={place} place={place} items={groups[place] ?? NONE} hidden={hidden} duration={duration} visible={visible} expand={expand} variant={variant} size={size} radius={radius} closeButton={closeButton} closeLabel={closeLabel} progress={progress} />
      ))}
    </section>
  )
  return host ? createPortal(region, host) : region
}
Toaster.displayName = 'Toaster'

/**
 * One corner's stack.
 * The newest toast is in front, the older ones peek out behind it, and they fan out on hover, focus or a tap.
 *
 * @param props The corner, its toasts, and what the Toaster passes down.
 * @returns The list of toasts.
 */
const Stack = memo<StackProps>(({ place, items, hidden, duration, visible, expand, variant, size, radius, closeButton, closeLabel, progress }) => {
  const list = useRef<HTMLOListElement>(null)
  const [heights, setHeights] = useState<Record<string, number>>({})
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const [pinned, setPinned] = useState(false)
  const held = hovered || focused || pinned
  const expanded = expand || held
  const top = place.startsWith('top')

  // one ResizeObserver for the whole stack; each toast hands in its content and gets measured with the rest
  const observer = useRef<ResizeObserver | null>(null)
  const observe = useCallback((id: string, el: HTMLElement | null) => {
    if (!el) return
    observer.current ??= new ResizeObserver((entries) =>
      setHeights((prev) => {
        let next = prev
        for (const entry of entries) {
          const key = (entry.target as HTMLElement).dataset.id!
          const h = Math.round(entry.borderBoxSize[0]?.blockSize ?? (entry.target as HTMLElement).offsetHeight)
          if (next[key] !== h) next = { ...next, [key]: h }
        }
        return next
      })
    )
    observer.current.observe(el)
    // measured now too, so the stack is right on the first frame
    const h = el.offsetHeight
    setHeights((prev) => (prev[id] === h ? prev : { ...prev, [id]: h }))
    return () => {
      observer.current?.unobserve(el)
      setHeights(({ [id]: _gone, ...rest }) => rest)
    }
  }, [])
  useEffect(() => () => observer.current?.disconnect(), [])

  // with every toast gone, the stack folds again
  useEffect(() => {
    if (items.length) return
    setHovered(false)
    setFocused(false)
    setPinned(false)
  }, [items.length])

  // a tap fans the stack out on a touch screen; a press anywhere else folds it
  useEffect(() => {
    if (!pinned) return
    const onDown = (e: globalThis.PointerEvent) => !list.current?.contains(e.target as Node) && setPinned(false)
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  }, [pinned])
  const onTap = useCallback(() => setPinned((p) => !p), [])

  // newest first; a closing toast keeps the place it last had while it fades, and no longer counts
  const lastLayout = useRef<Record<string, Layout>>({})
  const live = items.filter((t) => !t.closing).reverse()
  const front = live[0]
  const frontHeight = front ? (heights[front.id] ?? 0) : 0
  let offset = 0
  live.forEach((t, i) => {
    const own = heights[t.id] ?? 0
    lastLayout.current[t.id] =
      expanded ?
        { y: offset, scale: 1, height: own || undefined, index: i, hidden: i >= visible, faded: false }
      : { y: Math.min(i, visible - 1) * PEEK, scale: 1 - Math.min(i, visible) * 0.05, height: (i === 0 ? own : frontHeight) || undefined, index: i, hidden: i >= visible, faded: i > 0 }
    // the ones waiting hidden behind take no room
    if (i < visible) offset += own + GAP
  })
  for (const key of Object.keys(lastLayout.current)) if (!items.some((t) => t.id === key)) delete lastLayout.current[key]
  const shown = Math.min(live.length, visible)
  const height = expanded ? offset - GAP : frontHeight + (shown - 1) * PEEK

  const onBlur = (e: FocusEvent) => !e.currentTarget.contains(e.relatedTarget) && setFocused(false)

  return (
    <ol
      ref={list}
      data-slot='toast-stack'
      data-position={place}
      data-expanded={expanded || undefined}
      tabIndex={-1}
      onPointerEnter={(e) => e.pointerType === 'mouse' && setHovered(true)}
      onPointerLeave={(e) => e.pointerType === 'mouse' && setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={onBlur}
      // the area that keeps the stack open on hover: no transition, as nothing shows it
      style={{ height: live.length ? Math.max(0, height) : 0 }}
      className={tm('absolute m-0 list-none p-0 outline-none', PLACE[place], WIDTH[size], live.length && 'pointer-events-auto')}>
      {items.map((t) => {
        const l = lastLayout.current[t.id] ?? EMPTY_LAYOUT
        return (
          <Toast
            key={t.id}
            item={t}
            y={l.y}
            scale={l.scale}
            height={l.height}
            index={l.index}
            hidden={l.hidden}
            faded={l.faded}
            front={t === front}
            top={top}
            swipeX={SWIPE[place]}
            paused={hidden || held}
            duration={duration}
            variant={t.variant ?? variant}
            size={size}
            radius={radius}
            closeButton={closeButton}
            closeLabel={closeLabel}
            progress={t.progress ?? progress}
            observe={observe}
            onTap={onTap}
          />
        )
      })}
    </ol>
  )
})
Stack.displayName = 'ToastStack'

/**
 * One toast.
 * It slides in from its edge, counts down while nothing pauses it, and fades out on close.
 *
 * @param props The toast, its place in the stack, and its look.
 * @returns The list item.
 */
const Toast = memo<ToastProps>(({ item, y, scale, height, index, hidden, faded, front, top, swipeX, paused, duration: fallback, variant, size, radius, closeButton, closeLabel, progress, observe, onTap }) => {
  const ref = useRef<HTMLLIElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const bar = useRef<HTMLSpanElement>(null)
  const clock = useRef<Animation | null>(null)
  const drag = useRef<{ x: number; y: number; t: number; axis: 'x' | 'y' | null } | null>(null)
  // only a new toast slides in: one that moved into a modal with its region keeps its place
  const [fresh] = useState(() => Date.now() - item.born < ENTER)

  const state = item.state ?? 'default'
  const tone = state === 'loading' ? 'default' : state
  const duration = item.duration ?? (state === 'loading' ? Infinity : fallback)
  const timed = Number.isFinite(duration)
  const remaining = useRef(duration)
  const dir = top ? 1 : -1

  useLayoutEffect(() => observe(item.id, content.current), [item.id, observe])

  // a new message for the same id starts the full time again
  useEffect(() => {
    remaining.current = duration
  }, [item.updated, duration])

  // counts down what is left; hover, focus, a tap or a hidden tab stop the clock
  useEffect(() => {
    if (paused || item.closing || !Number.isFinite(remaining.current)) return
    const start = Date.now()
    const timer = setTimeout(() => dismissToast(item.id), Math.max(0, remaining.current))
    return () => {
      clearTimeout(timer)
      remaining.current -= Date.now() - start
    }
  }, [paused, item.closing, item.updated, item.id, duration])

  // the progress bar runs on the compositor, restarted by an update and paused with the clock
  useEffect(() => {
    const el = bar.current
    if (!el || !timed) return
    const run = el.animate([{ scale: '1 1' }, { scale: '0 1' }], { duration, easing: 'linear', fill: 'forwards' })
    clock.current = run
    return () => run.cancel()
  }, [item.updated, duration, timed, progress])
  useEffect(() => {
    const run = clock.current
    if (!run) return
    if (paused || item.closing) run.pause()
    else run.play()
  }, [paused, item.closing, item.updated, progress])

  // closing: focus moves on if it was here, then it fades out and leaves
  useEffect(() => {
    if (!item.closing) return
    const el = ref.current
    if (el?.contains(document.activeElement)) {
      const next = [...(el.parentElement?.querySelectorAll<HTMLElement>('[data-slot=toast]:not([data-closing])') ?? [])].filter((t) => t !== el).at(-1)
      if (next) next.focus({ preventScroll: true })
      else {
        returnFocus?.focus({ preventScroll: true })
        returnFocus = null
      }
    }
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    const timer = setTimeout(
      () => {
        removeToast(item.id)
        item.onDismiss?.()
      },
      reduce ? 0 : EXIT
    )
    return () => clearTimeout(timer)
  }, [item.closing, item.id]) // eslint-disable-line react-hooks/exhaustive-deps

  // ─── swiping toward a side, or toward its own edge, closes it ──────────────
  // written straight to the element: no render per pointer move
  const toward = (axis: 'x' | 'y', d: number) => (axis === 'x' ? swipeX === 0 || swipeX * d > 0 : -dir * d > 0)
  const onPointerDown = (e: PointerEvent) => {
    if (e.button !== 0 || item.dismissible === false || (e.target as Element).closest('button, a, input, select, textarea')) return
    drag.current = { x: e.clientX, y: e.clientY, t: e.timeStamp, axis: null }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const onPointerMove = (e: PointerEvent) => {
    const d = drag.current
    const el = ref.current
    if (!d || !el) return
    const dx = e.clientX - d.x
    const dy = e.clientY - d.y
    if (!d.axis) {
      if (Math.hypot(dx, dy) < 4) return
      d.axis = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y'
      el.dataset.swiping = ''
    }
    const raw = d.axis === 'x' ? dx : dy
    const moved = toward(d.axis, raw) ? raw : raw / 6
    el.style.translate = d.axis === 'x' ? `${moved}px 0` : `0 ${moved}px`
    el.style.opacity = String(Math.max(0.2, 1 - Math.abs(moved) / 240))
  }
  const onPointerUp = (e: PointerEvent) => {
    const d = drag.current
    const el = ref.current
    drag.current = null
    if (!d || !el) return
    if (!d.axis) return e.pointerType === 'touch' && e.type === 'pointerup' && onTap()
    delete el.dataset.swiping
    const raw = d.axis === 'x' ? e.clientX - d.x : e.clientY - d.y
    const speed = Math.abs(raw) / Math.max(1, e.timeStamp - d.t)
    el.style.opacity = ''
    if (toward(d.axis, raw) && (Math.abs(raw) > 60 || speed > 0.4)) {
      // flies off the way it was thrown
      el.style.translate = d.axis === 'x' ? `${Math.sign(raw) * 110}% 0` : `0 ${Math.sign(raw) * 110}%`
      dismissToast(item.id)
    } else el.style.translate = ''
  }

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'Escape' || item.dismissible === false) return
    // inside a modal, Escape closes the toast only
    e.preventDefault()
    e.stopPropagation()
    dismissToast(item.id)
  }

  const icon =
    item.icon === false ? null
    : item.icon !== undefined ? item.icon
    : ICONS[state]
  const part = PARTS[size]
  const solid = variant === 'solid'

  // its place in the stack; closing, it sinks a little toward its edge as it fades
  const transform = item.closing ? `translateY(${dir * y - dir * 8}px) scale(${scale * 0.96})` : `translateY(${dir * y}px) scale(${scale})`

  return (
    <li
      ref={ref}
      data-slot='toast'
      data-state={state}
      data-variant={variant}
      data-front={(front && !item.closing) || undefined}
      data-closing={item.closing || undefined}
      data-hidden={hidden || undefined}
      role={state === 'error' ? 'alert' : 'status'}
      aria-atomic='true'
      tabIndex={hidden || item.closing ? -1 : 0}
      inert={hidden || item.closing}
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      style={{ transform, height, zIndex: 100 - index }}
      className={tm(styles({ variant, tone, radius }), top ? 'top-0 origin-top' : 'bottom-0 origin-bottom', fresh && (top ? ENTER_TOP : ENTER_BOTTOM))}>
      <div ref={content} data-id={item.id} className={tm('flex items-start transition-opacity duration-200', part.box, faded && 'opacity-0')}>
        {icon && (
          <span key={state} aria-hidden='true' className={tm(ICON, part.icon, solid ? 'text-current' : ink({ tone }))}>
            {icon}
          </span>
        )}
        <div className='flex min-w-0 flex-1 flex-col'>
          <span className={tm('font-medium text-pretty', heading({ variant, tone }))}>{item.title}</span>
          {item.description && <span className={tm('text-pretty', solid ? 'opacity-90' : 'text-foreground-muted')}>{item.description}</span>}
        </div>
        {item.action && (
          <button
            type='button'
            onClick={() => {
              item.action?.onClick?.()
              dismissToast(item.id)
            }}
            className={tm(ACTION, part.action, corner({ radius }), solid ? 'border-current/40 bg-transparent text-current hover:bg-current/15' : 'border-border bg-surface text-foreground-primary hover:bg-surface-secondary')}>
            {item.action.label}
          </button>
        )}
        {closeButton && item.dismissible !== false && (
          <button
            type='button'
            aria-label={closeLabel}
            onClick={() => dismissToast(item.id)}
            className={tm(CLOSE, part.close, corner({ radius }), solid ? 'text-current opacity-70 hover:bg-current/15 hover:opacity-100' : 'text-foreground-muted hover:bg-eclipse/10 hover:text-foreground-primary dark:hover:bg-snow/10')}>
            <svg viewBox='0 0 16 16' fill='none' stroke='currentColor' strokeWidth='1.5' strokeLinecap='round' aria-hidden='true'>
              <path d='m4.5 4.5 7 7m0-7-7 7' />
            </svg>
          </button>
        )}
      </div>
      {progress && timed && <span ref={bar} aria-hidden='true' className={tm('absolute inset-x-0 bottom-0 h-0.5 ltr:origin-left rtl:origin-right', solid ? 'bg-current/40' : fill({ tone }))} />}
    </li>
  )
})
Toast.displayName = 'Toast'

/**
 * Shows a toast when its child is clicked.
 * For content rendered on the server, where `toast()` can't be called from a handler. It takes the same options as
 * {@link toast}, with the message as `title`.
 *
 * @param props The child, the message, and the toast's options.
 * @returns The child, in an inline wrapper.
 */
const ToastTrigger: FC<ToastTriggerProps> = ({ children, title, className, ...options }) => (
  <span data-slot='toast-trigger' className={tm('inline-flex w-fit', className)} onClick={() => toast(title, options)}>
    {children}
  </span>
)
ToastTrigger.displayName = 'ToastTrigger'

export { Toaster, ToastTrigger, toast, toastPromise, dismissToast }

//#endregion

//#region Toasts

/**
 * Shows a toast.
 * Pass an `id` that is already showing to change that toast in place: its words, state and time left all start again.
 *
 * @param title The message.
 * @param options Its details, look, timing and action.
 * @returns The toast's id.
 */
function toast(title: ReactNode, options: ToastOptions = {}) {
  const id = options.id ?? `toast-${++count}`
  const existing = toasts.find((t) => t.id === id && !t.closing)
  const next: Item = { born: Date.now(), ...existing, ...options, title, id, updated: ++count, closing: false }
  toasts = existing ? toasts.map((t) => (t === existing ? next : t)) : [...toasts.filter((t) => t.id !== id), next]
  emit()
  return id
}

/**
 * Shows a loading toast while a promise runs, then turns it into a success or an error.
 *
 * @param promise The promise, or a function that starts it.
 * @param messages What to say while it runs, and at the end.
 * @param options The toast's other options.
 * @returns The promise, so it can still be awaited.
 */
function toastPromise<T>(promise: Promise<T> | (() => Promise<T>), messages: PromiseMessages<T>, options: Omit<ToastOptions, 'state' | 'id'> = {}) {
  const id = toast(messages.loading, { ...options, duration: undefined, state: 'loading' })
  const run = typeof promise === 'function' ? promise() : promise
  run.then(
    (value) => toast(typeof messages.success === 'function' ? messages.success(value) : messages.success, { ...options, id, state: 'success' }),
    (error: unknown) => toast(typeof messages.error === 'function' ? messages.error(error) : messages.error, { ...options, id, state: 'error' })
  )
  return run
}

/**
 * Closes a toast.
 *
 * @param id The toast's id; every toast closes without one.
 */
function dismissToast(id?: string) {
  toasts = toasts.map((t) => (!t.closing && (id === undefined || t.id === id) ? { ...t, closing: true } : t))
  emit()
}

//#endregion

//#region Types

/**
 * What a toast is about, which sets its icon and colour.
 */
type State = 'default' | 'brand' | 'info' | 'success' | 'warning' | 'error' | 'loading'

/**
 * How much of the state's colour a toast shows.
 */
type Variant = 'default' | 'filled' | 'outline' | 'solid'

/**
 * A corner of the window, or the middle of its top or bottom.
 */
type Position = 'top-left' | 'top-center' | 'top-right' | 'bottom-left' | 'bottom-center' | 'bottom-right'

/**
 * The toasts' size.
 */
type Size = 'sm' | 'md' | 'lg'

/**
 * How round the corners are.
 */
type Radius = 'none' | 'sm' | 'md' | 'lg'

/**
 * What a toast can be given besides its message.
 */
export type ToastOptions = {
  /**
   * Set it to update a toast that is already showing, instead of adding one.
   */
  id?: string
  /**
   * A second line.
   */
  description?: ReactNode
  /**
   * Its colour and icon; `error` is read out at once; `loading` shows a spinner and stays until it is updated.
   */
  state?: State
  /**
   * `default` a quiet card with the colour in the icon, `filled` a tint, `outline` a border, `solid` the colour itself. Defaults to the Toaster's.
   */
  variant?: Variant
  /**
   * Replaces the state's icon; `false` shows none.
   */
  icon?: ReactNode | false
  /**
   * How long it stays, in ms; `Infinity` keeps it until it is closed. Defaults to the Toaster's.
   */
  duration?: number
  /**
   * A bar along the bottom that shows the time left. Defaults to the Toaster's.
   */
  progress?: boolean
  /**
   * One button, such as Undo; a click runs `onClick` and closes the toast.
   */
  action?: { label: string; onClick?: () => void }
  /**
   * `false` hides the ×, ignores Escape and can't be swiped: it closes on its timer, its action or `dismissToast`.
   */
  dismissible?: boolean
  /**
   * A corner other than the Toaster's.
   */
  position?: Position
  /**
   * The `id` of the Toaster to show it in, when there is more than one.
   */
  toaster?: string
  /**
   * Called once it has closed, for any reason.
   */
  onDismiss?: () => void
}

/**
 * The messages of {@link toastPromise}.
 */
type PromiseMessages<T> = {
  /**
   * Shown while the promise runs.
   */
  loading: ReactNode
  /**
   * Shown once it resolves; a function gets the value.
   */
  success: ReactNode | ((value: T) => ReactNode)
  /**
   * Shown when it rejects; a function gets the error.
   */
  error: ReactNode | ((error: unknown) => ReactNode)
}

/**
 * The props of {@link Toaster}.
 */
export type ToasterProps = {
  /**
   * Tells Toasters apart when a page has more than one; toasts pick one with their `toaster` option.
   */
  id?: string
  /**
   * The corner toasts appear in.
   */
  position?: Position
  /**
   * How long a toast stays, in ms.
   */
  duration?: number
  /**
   * How many toasts show in a stack; older ones wait hidden behind.
   */
  visible?: number
  /**
   * Keeps every stack fanned out, instead of only on hover, focus or a tap.
   */
  expand?: boolean
  /**
   * The toasts' look; each toast can pick its own.
   */
  variant?: Variant
  /**
   * Text, padding and width: 288, 320 or 384px.
   */
  size?: Size
  /**
   * How round the corners are.
   */
  radius?: Radius
  /**
   * The × on each toast.
   */
  closeButton?: boolean
  /**
   * The ×'s name for screen readers.
   */
  closeLabel?: string
  /**
   * A bar along the bottom of each toast that shows the time left.
   */
  progress?: boolean
  /**
   * Names the region for screen readers.
   */
  label?: string
  /**
   * The key that moves focus to the newest toast; an empty string turns it off.
   */
  hotkey?: string
  /**
   * Extra classes for the region.
   */
  className?: string
}

/**
 * The props of {@link ToastTrigger}: the message, the child, and the toast's options.
 */
export type ToastTriggerProps = ToastOptions & {
  /**
   * The message.
   */
  title: ReactNode
  /**
   * The element that shows the toast on a click, usually a button.
   */
  children: ReactNode
  /**
   * Classes for the inline wrapper around it.
   */
  className?: string
}

/**
 * A toast in the store.
 */
type Item = ToastOptions & {
  /**
   * Tells it apart from the others.
   */
  id: string
  /**
   * The message.
   */
  title: ReactNode
  /**
   * When it was first shown, in ms.
   */
  born: number
  /**
   * Goes up with every update, which starts its time again.
   */
  updated: number
  /**
   * `true` while it fades out, `false` before.
   */
  closing: boolean
}

/**
 * A toast's place in its stack.
 */
type Layout = {
  /**
   * How far it sits from the stack's edge, in px.
   */
  y: number
  /**
   * How large it is drawn; `1` is full size.
   */
  scale: number
  /**
   * Its height in px; its own until it is measured.
   */
  height?: number
  /**
   * Its place, counted from the front.
   */
  index: number
  /**
   * `true` when it waits unseen behind the others, `false` when it shows.
   */
  hidden: boolean
  /**
   * `true` when its content is hidden because another toast covers it, `false` otherwise.
   */
  faded: boolean
}

/**
 * The props of a stack.
 */
type StackProps = {
  /**
   * The corner the stack sits in.
   */
  place: Position
  /**
   * Its toasts, oldest first.
   */
  items: Item[]
  /**
   * `true` while the tab is in the background, `false` while it is in view.
   */
  hidden: boolean
  /**
   * How long a toast stays, in ms.
   */
  duration: number
  /**
   * How many toasts show; older ones wait hidden behind.
   */
  visible: number
  /**
   * `true` keeps the stack fanned out, `false` fans it out on hover, focus or a tap.
   */
  expand: boolean
  /**
   * The toasts' look.
   */
  variant: Variant
  /**
   * The toasts' text, padding and width.
   */
  size: Size
  /**
   * How round the corners are.
   */
  radius: Radius
  /**
   * `true` puts a × on each toast, `false` none.
   */
  closeButton: boolean
  /**
   * The ×'s name for screen readers.
   */
  closeLabel: string
  /**
   * `true` shows the time left as a bar, `false` hides it.
   */
  progress: boolean
}

/**
 * The props of one toast.
 */
type ToastProps = Omit<Layout, 'height'> & {
  /**
   * The toast.
   */
  item: Item
  /**
   * Its height in px; its own until it is measured.
   */
  height?: number
  /**
   * `true` for the newest toast of the stack, `false` for the rest.
   */
  front: boolean
  /**
   * `true` for a stack at the top of the window, `false` at the bottom.
   */
  top: boolean
  /**
   * The side a sideways swipe closes it toward: `-1` left, `1` right, `0` either.
   */
  swipeX: -1 | 0 | 1
  /**
   * `true` stops its timer, `false` lets it run.
   */
  paused: boolean
  /**
   * How long a toast stays, in ms.
   */
  duration: number
  /**
   * The toasts' look.
   */
  variant: Variant
  /**
   * The toasts' text, padding and width.
   */
  size: Size
  /**
   * How round the corners are.
   */
  radius: Radius
  /**
   * `true` puts a × on each toast, `false` none.
   */
  closeButton: boolean
  /**
   * The ×'s name for screen readers.
   */
  closeLabel: string
  /**
   * `true` shows the time left as a bar, `false` hides it.
   */
  progress: boolean
  /**
   * Has the stack measure its content.
   */
  observe: (id: string, el: HTMLElement | null) => (() => void) | undefined
  /**
   * Called when it is tapped on a touch screen.
   */
  onTap: () => void
}

//#endregion

//#region Constants

/**
 * An empty list.
 * Always the same one, so an empty corner doesn't re-render.
 */
const NONE: Item[] = []

/**
 * Every place a stack can sit.
 */
const POSITIONS: Position[] = ['top-left', 'top-center', 'top-right', 'bottom-left', 'bottom-center', 'bottom-right']

/**
 * The space between fanned-out toasts, in px.
 */
const GAP = 8

/**
 * How far each older toast peeks out of a folded stack, in px.
 */
const PEEK = 10

/**
 * How long a toast counts as new and slides in, in ms.
 */
const ENTER = 400

/**
 * How long a closing toast takes to fade, in ms.
 */
const EXIT = 200

/**
 * The place of a toast before the stack has laid it out.
 */
const EMPTY_LAYOUT: Layout = { y: 0, scale: 1, index: 0, hidden: false, faded: false }

/**
 * Where each stack sits: 16px from the window's edges.
 */
const PLACE: Record<Position, string> = {
  'top-left': 'top-4 left-4',
  'top-center': 'top-4 left-1/2 -translate-x-1/2',
  'top-right': 'top-4 right-4',
  'bottom-left': 'bottom-4 left-4',
  'bottom-center': 'bottom-4 left-1/2 -translate-x-1/2',
  'bottom-right': 'bottom-4 right-4',
}

/**
 * The side a sideways swipe closes toward.
 * It is the nearest one; centred stacks close either way.
 */
const SWIPE: Record<Position, -1 | 0 | 1> = { 'top-left': -1, 'top-center': 0, 'top-right': 1, 'bottom-left': -1, 'bottom-center': 0, 'bottom-right': 1 }

/**
 * The stack's width, by size.
 */
const WIDTH: Record<Size, string> = {
  sm: 'w-72 max-w-[calc(100vw-2rem)]',
  md: 'w-80 max-w-[calc(100vw-2rem)]',
  lg: 'w-96 max-w-[calc(100vw-2rem)]',
}

/**
 * The parts that grow with `size`, on the library's steps, as in Alert.
 */
const PARTS = {
  sm: { box: 'gap-2 px-3 py-2.5 text-sm', icon: '[&_svg]:size-3.5', action: 'h-6 px-2', close: '-my-0.5 -me-1.5 size-6 [&_svg]:size-3.5' },
  md: { box: 'gap-2.5 p-3 text-base', icon: '[&_svg]:size-4', action: 'h-7 px-2.5', close: '-my-0.5 -me-1.5 size-7 [&_svg]:size-4' },
  lg: { box: 'gap-3 p-4 text-base', icon: '[&_svg]:size-4.5', action: 'h-8 px-3', close: '-my-1 -me-2 size-8 [&_svg]:size-4.5' },
}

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
 * The "i" in a circle, for `info`.
 */
const INFO = (
  <Svg>
    <circle cx='8' cy='8' r='6.25' />
    <path d='M8 7.25V11M8 5h.01' />
  </Svg>
)

/**
 * The icon of each state.
 * A plain toast has none, and `loading` a spinner.
 */
const ICONS: Record<State, ReactNode> = {
  default: null,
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
  loading: (
    <Svg>
      <path d='M8 1.75a6.25 6.25 0 1 1-6.25 6.25' className='origin-center motion-safe:animate-spin' />
    </Svg>
  ),
}

//#endregion

//#region State

/**
 * Every toast on the page, oldest first.
 */
let toasts: Item[] = []

/**
 * Counts toasts and updates, for ids and for restarting timers.
 */
let count = 0

/**
 * The Toasters to tell when the toasts change.
 */
const listeners = new Set<() => void>()

/**
 * Where focus was before the hotkey, to return to once the toasts are gone.
 */
let returnFocus: HTMLElement | null = null

/**
 * The modal the region sits in, or `null` when none is open.
 */
let modalHost: HTMLDialogElement | null = null

/**
 * Watches for dialogs opening and closing, while a Toaster is on the page.
 */
let modalObserver: MutationObserver | null = null

/**
 * The Toasters to tell when the top modal changes.
 */
const modalListeners = new Set<() => void>()

/**
 * The open modals, in the order they opened.
 */
const opened: HTMLDialogElement[] = []

//#endregion

//#region Styles

/**
 * A new toast at the top slides down from its edge and fades in.
 * It starts from `@starting-style`: no extra render.
 */
const ENTER_TOP = 'starting:-translate-y-full starting:opacity-0'

/**
 * A new toast at the bottom slides up from its edge and fades in.
 * It starts from `@starting-style`: no extra render.
 */
const ENTER_BOTTOM = 'starting:translate-y-full starting:opacity-0'

/**
 * The card.
 * It moves over 400ms on a curve that starts at once and lands softly, and closes in 200ms, accelerating away. A swipe turns
 * transitions off while the finger is down. Reduced motion: only the opacity changes.
 *
 * The colours follow Alert: `default` a quiet card with the state in the icon, `filled` a tint, `outline` a border in the
 * state colour, `solid` the colour itself. The hairline is drawn inside, so it doesn't add height.
 */
const styles = cva(
  [
    'absolute inset-x-0 m-0 cursor-default touch-none overflow-hidden shadow-lg outline-none select-none inset-ring',
    'transition-[transform,translate,opacity,height] duration-400 ease-[cubic-bezier(.22,1,.36,1)]',
    'data-closing:opacity-0 data-closing:duration-200 data-closing:ease-in data-hidden:opacity-0 data-swiping:transition-none',
    'motion-reduce:transition-opacity',
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-eclipse dark:focus-visible:outline-snow',
  ],
  {
    variants: {
      variant: { default: 'bg-surface text-foreground-primary inset-ring-border', filled: null, outline: 'bg-surface text-foreground-primary', solid: null },
      tone: { default: null, brand: null, info: null, success: null, warning: null, error: null },
      radius: { none: 'rounded-none', sm: 'rounded-sm', md: 'rounded-md', lg: 'rounded-xl' },
    },
    compoundVariants: [
      // ─── filled ───────────────────────────────────────────────────────────────
      { variant: 'filled', tone: 'default', class: 'bg-surface-secondary text-foreground-primary inset-ring-border' },
      { variant: 'filled', tone: 'brand', class: 'bg-brand-alt text-foreground-primary inset-ring-brand-alt' },
      { variant: 'filled', tone: 'info', class: 'bg-info-alt text-foreground-primary inset-ring-info-alt' },
      { variant: 'filled', tone: 'success', class: 'bg-success-alt text-foreground-primary inset-ring-success-alt' },
      { variant: 'filled', tone: 'warning', class: 'bg-warning-alt text-foreground-primary inset-ring-warning-alt' },
      { variant: 'filled', tone: 'error', class: 'bg-error-alt text-foreground-primary inset-ring-error-alt' },
      // ─── outline ──────────────────────────────────────────────────────────────
      { variant: 'outline', tone: 'default', class: 'inset-ring-eclipse dark:inset-ring-snow' },
      { variant: 'outline', tone: 'brand', class: 'inset-ring-brand' },
      { variant: 'outline', tone: 'info', class: 'inset-ring-info' },
      { variant: 'outline', tone: 'success', class: 'inset-ring-success' },
      { variant: 'outline', tone: 'warning', class: 'inset-ring-warning' },
      { variant: 'outline', tone: 'error', class: 'inset-ring-error' },
      // ─── solid ────────────────────────────────────────────────────────────────
      { variant: 'solid', tone: 'default', class: 'bg-eclipse text-snow inset-ring-eclipse dark:bg-snow dark:text-eclipse dark:inset-ring-snow' },
      { variant: 'solid', tone: 'brand', class: 'bg-brand text-brand-foreground inset-ring-brand' },
      { variant: 'solid', tone: 'info', class: 'bg-info text-info-foreground inset-ring-info' },
      { variant: 'solid', tone: 'success', class: 'bg-success text-success-foreground inset-ring-success' },
      { variant: 'solid', tone: 'warning', class: 'bg-warning text-warning-foreground inset-ring-warning' },
      { variant: 'solid', tone: 'error', class: 'bg-error text-error-foreground inset-ring-error' },
    ],
    defaultVariants: { variant: 'default', tone: 'default', radius: 'sm' },
  }
)

/**
 * The icon's box.
 * One line tall, so the icon sits centred on the title's first line; a new state pops it in again.
 */
const ICON = 'flex h-lh shrink-0 items-center motion-safe:transition-[scale,opacity] motion-safe:duration-200 motion-safe:ease-out motion-safe:starting:scale-75 motion-safe:starting:opacity-0'

/**
 * The icon's colour: the state's strong shade.
 */
const ink = cva('', {
  variants: {
    tone: {
      default: 'text-foreground-muted',
      brand: 'text-brand-alt-foreground',
      info: 'text-info-alt-foreground',
      success: 'text-success-alt-foreground',
      warning: 'text-warning-alt-foreground',
      error: 'text-error-alt-foreground',
    },
  },
})

/**
 * The title's colour.
 * Primary on the quiet card; on `filled` and `outline` it takes the state's strong shade, as Badge's text does.
 */
const heading = cva('', {
  variants: {
    variant: { default: 'text-foreground-primary', filled: null, outline: null, solid: 'text-current' },
    tone: { default: null, brand: null, info: null, success: null, warning: null, error: null },
  },
  compoundVariants: [
    { variant: ['filled', 'outline'], tone: 'default', class: 'text-foreground-primary' },
    { variant: ['filled', 'outline'], tone: 'brand', class: 'text-brand-alt-foreground' },
    { variant: ['filled', 'outline'], tone: 'info', class: 'text-info-alt-foreground' },
    { variant: ['filled', 'outline'], tone: 'success', class: 'text-success-alt-foreground' },
    { variant: ['filled', 'outline'], tone: 'warning', class: 'text-warning-alt-foreground' },
    { variant: ['filled', 'outline'], tone: 'error', class: 'text-error-alt-foreground' },
  ],
})

/**
 * The progress bar, in the state's colour.
 */
const fill = cva('', {
  variants: {
    tone: { default: 'bg-foreground-muted/50', brand: 'bg-brand', info: 'bg-info', success: 'bg-success', warning: 'bg-warning', error: 'bg-error' },
  },
})

/**
 * The action: a small outline button.
 */
const ACTION = [
  'inline-flex shrink-0 cursor-pointer items-center self-center border font-medium',
  'transition-[background-color,scale] duration-120 motion-safe:active:scale-95',
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current',
].join(' ')

/**
 * The ×.
 * A ghost icon button pulled into the corner, as on Alert.
 */
const CLOSE = [
  'grid shrink-0 cursor-pointer place-items-center',
  'transition-[color,background-color,opacity,scale] duration-120 motion-safe:active:scale-95',
  'focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current',
].join(' ')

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
 * Takes a closed toast out of the store.
 *
 * @param id The toast's id.
 */
const removeToast = (id: string) => {
  toasts = toasts.filter((t) => t.id !== id || !t.closing)
  emit()
}

/**
 * Listens for toasts being added, changed or removed.
 *
 * @param listener Called on every change.
 * @returns A function that stops listening.
 */
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/**
 * Reads the toasts in the browser.
 *
 * @returns Every toast.
 */
const snapshot = () => toasts

/**
 * Reads the toasts on the server, where there are never any.
 *
 * @returns An empty list.
 */
const serverSnapshot = () => NONE

/**
 * Tells every Toaster that the toasts changed.
 */
const emit = () => listeners.forEach((listener) => listener())

/**
 * Listens for the tab going to the background and coming back.
 * Timers stop while it is away.
 *
 * @param listener Called on every change.
 * @returns A function that stops listening.
 */
const subscribeVisibility = (listener: () => void) => {
  document.addEventListener('visibilitychange', listener)
  return () => document.removeEventListener('visibilitychange', listener)
}

/**
 * Listens for the top modal changing.
 * A modal dialog makes everything outside it inert, so while one is open the region moves into the one opened last. One
 * MutationObserver watches for dialogs opening and closing, shared by every Toaster.
 *
 * @param listener Called on every change.
 * @returns A function that stops listening.
 */
const subscribeModals = (listener: () => void) => {
  modalListeners.add(listener)
  if (!modalObserver) {
    modalObserver = new MutationObserver(syncModals)
    modalObserver.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['open'] })
    syncModals()
  }
  return () => {
    modalListeners.delete(listener)
    if (modalListeners.size) return
    modalObserver?.disconnect()
    modalObserver = null
    opened.length = 0
    modalHost = null
  }
}

/**
 * Finds the modal opened last, and tells the Toasters when it changed.
 */
const syncModals = () => {
  const modals = [...document.querySelectorAll('dialog')].filter((d) => d.matches(':modal'))
  for (let i = opened.length - 1; i >= 0; i--) if (!modals.includes(opened[i])) opened.splice(i, 1)
  for (const d of modals) if (!opened.includes(d)) opened.push(d)
  const next = opened.at(-1) ?? null
  if (next === modalHost) return
  modalHost = next
  modalListeners.forEach((listener) => listener())
}

//#endregion
