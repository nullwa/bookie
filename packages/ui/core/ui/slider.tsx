'use client'

import { type ComponentProps, type FC, type KeyboardEvent, type PointerEvent, useEffect, useId, useRef, useState } from 'react'
import { FieldMessage, messageId } from './field-message'
import { Label } from './label'
import { useLocale, useRadius, useSize } from '../utils/theme'
import { tm, cva, type VariantProps } from '../utils/tw-merge'

//#region Component

/**
 * // core/ui/slider.tsx
 * Figma source: → Slider;
 *
 * One bar, three jobs, set by `mode`:
 * - `progress`: shows how far a task has come; read-only. Without a value it loops, for work of unknown length.
 * - `slider`: one handle, to pick a value.
 * - `range`: two handles, to pick a span between them.
 *
 * Handles are `role='slider'` with the full keyboard (arrows, Page Up/Down, Home/End), and send their value
 * with a form through hidden inputs when given a `name`.
 *
 * @param props The mode, the value and its limits, the texts, the look, and every attribute of `<div>`.
 * @returns The label row, the bar, and the hint or error under it.
 */
const Slider: FC<Props> = (props) => {
  const {
    mode = 'slider',
    label,
    description,
    error,
    showValue,
    format,
    locale: localeProp,
    min = 0,
    max = 100,
    step = 1,
    minDistance = 0,
    marks,
    value,
    defaultValue,
    onValueChange,
    onValueCommit,
    disabled,
    name,
    state,
    size: sizeProp,
    radius: radiusProp,
    className,
    'aria-label': ariaLabel,
    ...rest
  } = props as AllProps
  const size = useSize(sizeProp)
  const locale = useLocale(localeProp)
  const radius = useRadius(radiusProp)

  const id = useId()
  const labelId = `${id}-label`
  const describedBy = messageId(id, { description, error })
  const isProgress = mode === 'progress'
  const isRange = mode === 'range'

  // ─── values: one list for both slider (one value) and range (two) ──────────
  const controlled = value !== undefined
  const [own, setOwn] = useState<number[]>(() => toList(defaultValue, isRange, min, max))
  // always one value for a slider and two for a range, even when `mode` changes after the first render
  const values = isProgress ? [] : toList(controlled ? value : own, isRange, min, max)
  const latest = useRef(values)
  latest.current = values

  // a fixed locale by default, so the server and the browser write the same number
  const nf = new Intl.NumberFormat(locale, format)
  const show = (v: number) => nf.format(v)
  const ratio = (v: number) => (max === min ? 0 : clamp((v - min) / (max - min), 0, 1))

  const snap = (v: number) => {
    const stepped = Math.round((v - min) / step) * step + min
    // drop float noise from steps like 0.1
    const decimals = (String(step).split('.')[1] ?? '').length
    return clamp(Number(stepped.toFixed(decimals)), min, max)
  }

  const emit = (next: number[], callback: ((v: never) => void) | undefined) => (callback as ((v: number | [number, number]) => void) | undefined)?.(isRange ? [next[0], next[1]] : next[0])

  // moves one handle; a range keeps its handles in order and `minDistance` apart
  const move = (index: number, raw: number) => {
    const current = latest.current
    let v = snap(raw)
    if (isRange) v = index === 0 ? Math.min(v, current[1] - minDistance) : Math.max(v, current[0] + minDistance)
    if (v === current[index]) return current
    const next = [...current]
    next[index] = v
    latest.current = next
    if (!controlled) setOwn(next)
    emit(next, onValueChange)
    return next
  }

  // ─── pointer: press anywhere on the track, the nearest handle jumps there and follows ────
  const trackRef = useRef<HTMLDivElement>(null)
  const thumbRefs = useRef<(HTMLSpanElement | null)[]>([])
  const active = useRef<number | null>(null)
  const [dragging, setDragging] = useState(false)

  const valueAt = (clientX: number) => {
    const rect = trackRef.current!.getBoundingClientRect()
    const thumb = thumbRefs.current[0]?.offsetWidth ?? 0
    // measured from where the track starts: its right end in right-to-left text
    const x = isRtl(trackRef.current!) ? rect.right - clientX : clientX - rect.left
    // handles stay inside the track, so the usable width is one handle narrower
    const p = clamp((x - thumb / 2) / (rect.width - thumb), 0, 1)
    return min + p * (max - min)
  }

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (disabled || e.button !== 0) return
    e.preventDefault()
    const v = valueAt(e.clientX)
    const [a, b] = latest.current
    // the handle nearest the press; when both sit on one spot, the side pressed decides
    const index =
      !isRange ? 0
      : v < a ? 0
      : v > b ? 1
      : Math.abs(v - a) <= Math.abs(v - b) ? 0
      : 1
    active.current = index
    e.currentTarget.setPointerCapture(e.pointerId)
    setDragging(true)
    move(index, v)
    thumbRefs.current[index]?.focus({ preventScroll: true })
  }

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (active.current === null) return
    move(active.current, valueAt(e.clientX))
  }

  const onPointerUp = () => {
    if (active.current === null) return
    active.current = null
    setDragging(false)
    emit(latest.current, onValueCommit)
  }

  // ─── keyboard on a handle ────────────────────────────────────────────────────
  const onKeyDown = (index: number) => (e: KeyboardEvent<HTMLSpanElement>) => {
    if (disabled) return
    const big = Math.max(step, (max - min) / 10)
    const now = latest.current[index]
    // ← and → follow the track, which starts at the right in right-to-left text
    const right = (e.shiftKey ? big : step) * (isRtl(e.currentTarget) ? -1 : 1)
    const target: Record<string, number> = {
      ArrowRight: now + right,
      ArrowUp: now + (e.shiftKey ? big : step),
      ArrowLeft: now - right,
      ArrowDown: now - (e.shiftKey ? big : step),
      PageUp: now + big,
      PageDown: now - big,
      Home: min,
      End: max,
    }
    if (!(e.key in target)) return
    e.preventDefault()
    const next = move(index, target[e.key])
    emit(next, onValueCommit)
  }

  // ─── progress with no value: a bar that sweeps across, from the Web Animations API ────
  const fillRef = useRef<HTMLDivElement>(null)
  const indeterminate = isProgress && (value === undefined || value === null)
  useEffect(() => {
    const el = fillRef.current
    if (!indeterminate || !el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const way = isRtl(el) ? -1 : 1
    const anim = el.animate([{ transform: `translateX(${-100 * way}%)` }, { transform: `translateX(${250 * way}%)` }], { duration: 1400, iterations: Infinity, easing: 'cubic-bezier(0.65, 0, 0.35, 1)' })
    return () => anim.cancel()
  }, [indeterminate])

  // ─── the readout: "64%", "40", or "20 – 80" ─────────────────────────────────
  const progressValue = typeof value === 'number' ? value : null
  const readout =
    isProgress ?
      progressValue === null ? null
      : format ? show(progressValue)
      : new Intl.NumberFormat(locale, { style: 'percent' }).format(ratio(progressValue))
    : values.map(show).join(' – ')

  const header = (label || showValue) && (
    <div className={tm('flex items-baseline justify-between gap-3', size === 'sm' ? 'text-sm' : 'text-base')}>
      {label && (
        // not `disabled`: the whole slider is dimmed already
        <Label as='span' id={labelId} size={size}>
          {label}
        </Label>
      )}
      {showValue && readout !== null && <span className='ms-auto text-foreground-muted tabular-nums'>{readout}</span>}
    </div>
  )

  // ─── progress ────────────────────────────────────────────────────────────────
  if (isProgress) {
    return (
      <div data-slot='slider' data-mode='progress' className={tm('flex w-full flex-col gap-2', className)} {...rest}>
        {header}
        <div
          role='progressbar'
          aria-labelledby={label ? labelId : undefined}
          aria-label={label ? undefined : ariaLabel}
          aria-valuemin={min}
          aria-valuemax={max}
          aria-valuenow={progressValue ?? undefined}
          aria-valuetext={readout ?? undefined}
          aria-busy={indeterminate || undefined}
          aria-describedby={describedBy}
          className={track({ size, radius })}>
          <div
            ref={fillRef}
            className={tm(fill({ state }), 'inset-y-0 inset-s-0', indeterminate ? 'w-2/5 motion-reduce:w-full motion-reduce:opacity-40' : 'motion-safe:transition-[width] motion-safe:duration-300 motion-safe:ease-out')}
            style={indeterminate ? undefined : { width: `${ratio(progressValue!) * 100}%` }}
          />
        </div>
        <FieldMessage fieldId={id} description={description} error={error} />
      </div>
    )
  }

  // ─── slider and range ────────────────────────────────────────────────────────
  // a handle's starting edge, and the track position under its centre
  const at = (v: number) => `calc((100% - var(--thumb)) * ${ratio(v)})`
  const centre = (v: number) => `calc((100% - var(--thumb)) * ${ratio(v)} + var(--thumb) / 2)`
  const from = isRange ? values[0] : min
  const to = isRange ? values[1] : values[0]
  const markList = (marks ?? []).map((m) => (typeof m === 'number' ? { value: m, label: undefined } : m))

  return (
    <div data-slot='slider' data-mode={mode} data-disabled={disabled || undefined} className={tm('flex w-full flex-col gap-2 data-disabled:opacity-60', className)} {...rest}>
      {header}

      <div ref={trackRef} data-dragging={dragging || undefined} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp} className={area({ size, disabled: !!disabled })}>
        <div className={track({ size, radius })}>
          {/* one handle fills from the track's edge, a range from handle to handle; it glides on a click, but sticks to the pointer while dragging */}
          <div
            className={tm(fill({ state }), 'inset-y-0 motion-safe:transition-[inset-inline-start,width] motion-safe:duration-150 motion-safe:ease-out in-data-dragging:transition-none')}
            style={isRange ? { insetInlineStart: centre(from), width: `calc(${centre(to)} - ${centre(from)})` } : { insetInlineStart: 0, width: centre(to) }}
          />
        </div>

        {markList.map((m) => (
          <span key={m.value} aria-hidden='true' className={tm(MARK, m.value >= from && m.value <= to ? 'bg-white/60 dark:bg-eclipse/40' : 'bg-foreground-muted/50')} style={{ insetInlineStart: centre(m.value) }} />
        ))}

        {values.map((v, i) => (
          <span
            key={i}
            ref={(node) => {
              thumbRefs.current[i] = node
            }}
            role='slider'
            aria-describedby={describedBy}
            aria-invalid={error ? true : undefined}
            tabIndex={disabled ? -1 : 0}
            aria-labelledby={
              label ?
                isRange ?
                  `${labelId} ${id}-thumb-${i}`
                : labelId
              : undefined
            }
            aria-label={
              label ? undefined
              : isRange ?
                `${ariaLabel}, ${i === 0 ? 'minimum' : 'maximum'}`
              : ariaLabel
            }
            aria-valuemin={isRange && i === 1 ? values[0] : min}
            aria-valuemax={isRange && i === 0 ? values[1] : max}
            aria-valuenow={v}
            aria-valuetext={show(v)}
            aria-orientation='horizontal'
            aria-disabled={disabled || undefined}
            onKeyDown={onKeyDown(i)}
            className={thumb({ state, radius })}
            style={{ insetInlineStart: at(v) }}>
            {/* names each handle of a range for screen readers: "Price, minimum" */}
            {isRange && label && (
              <span id={`${id}-thumb-${i}`} className='sr-only'>
                {i === 0 ? 'minimum' : 'maximum'}
              </span>
            )}
          </span>
        ))}
      </div>

      {markList.some((m) => m.label) && (
        <div className={tm('relative h-lh text-foreground-muted', size === 'sm' ? 'text-xs' : 'text-sm', SIZE_VAR[size ?? 'md'])}>
          {markList.map(
            (m) =>
              m.label && (
                // the end captions line up with the track's ends instead of hanging past them
                <span
                  key={m.value}
                  className={tm('absolute whitespace-nowrap', m.value > min && m.value < max && '-translate-x-1/2 rtl:translate-x-1/2')}
                  style={
                    m.value <= min ? { insetInlineStart: 0 }
                    : m.value >= max ?
                      { insetInlineEnd: 0 }
                    : { insetInlineStart: centre(m.value) }
                  }>
                  {m.label}
                </span>
              )
          )}
        </div>
      )}

      <FieldMessage fieldId={id} description={description} error={error} />
      {name && values.map((v, i) => <input key={i} type='hidden' name={name} value={v} disabled={disabled} />)}
    </div>
  )
}
Slider.displayName = 'Slider'
export { Slider }

//#endregion

//#region Types

/**
 * The look: the track's size and corners, and the colour of its filled part.
 */
type Look = VariantProps<typeof track> & VariantProps<typeof fill>

/**
 * The props every mode takes.
 * Without a `label` it needs an `aria-label`.
 */
type Base = Omit<ComponentProps<'div'>, 'defaultValue' | 'onChange' | 'children'> &
  Look & {
    /**
     * A hint under the slider; an error takes its place while there is one.
     */
    description?: string
    /**
     * An error from outside, such as the server's; shown and announced at once.
     */
    error?: string
    /**
     * Shows the value at the end of the label row: "64%", "40", "20 – 80".
     */
    showValue?: boolean
    /**
     * How numbers are written, as Intl.NumberFormat options: { style: 'currency', currency: 'EUR' }.
     */
    format?: Intl.NumberFormatOptions
    /**
     * The locale numbers are written in; fixed, so the server and the browser agree.
     * The theme's by default, which is `en-US` without one.
     */
    locale?: string
    /**
     * The start of the track; `0` by default.
     */
    min?: number
    /**
     * The end of the track; `100` by default.
     */
    max?: number
  } & ({ label: string } | { 'label'?: undefined; 'aria-label': string })

/**
 * The props of the modes with handles.
 */
type Interactive = {
  /**
   * The distance between two values; `1` by default.
   */
  step?: number
  /**
   * Dims the slider and stops its handles.
   */
  disabled?: boolean
  /**
   * Sends the value with a form: one field, or two of the same name for a range.
   */
  name?: string
  /**
   * Points on the track, with an optional caption under it.
   */
  marks?: (number | { value: number; label?: string })[]
}

/**
 * The props, by `mode`.
 */
type Props = Base &
  (
    | {
        /**
         * Read-only progress; leave out `value` for work of unknown length.
         */
        mode: 'progress'
        /**
         * The value, controlled.
         */
        value?: number | null
      }
    | (Interactive & {
        /**
         * One handle (the default).
         */
        mode?: 'slider'
        /**
         * The value, controlled.
         */
        value?: number
        /**
         * The value to start with, uncontrolled.
         */
        defaultValue?: number
        /**
         * Every change while dragging or pressing a key.
         */
        onValueChange?: (value: number) => void
        /**
         * Once, when the handle is let go: the moment to save.
         */
        onValueCommit?: (value: number) => void
      })
    | (Interactive & {
        /**
         * Two handles, for a span.
         */
        mode: 'range'
        /**
         * The value, controlled.
         */
        value?: [number, number]
        /**
         * The value to start with, uncontrolled.
         */
        defaultValue?: [number, number]
        /**
         * Called on every change while dragging or pressing a key.
         */
        onValueChange?: (value: [number, number]) => void
        /**
         * Called once, when the handle is let go: the moment to save.
         */
        onValueCommit?: (value: [number, number]) => void
        /**
         * The smallest gap the two handles keep.
         */
        minDistance?: number
      })
  )

/**
 * Every prop of every mode, as optional: what the body reads.
 */
type AllProps = Omit<Base, 'label' | 'aria-label'> &
  Interactive & {
    /**
     * Which of the three jobs it does.
     */
    'mode'?: 'progress' | 'slider' | 'range'
    /**
     * The name shown above the track.
     */
    'label'?: string
    /**
     * The name for screen readers, when no `label` is shown.
     */
    'aria-label'?: string
    /**
     * The value, controlled.
     */
    'value'?: number | [number, number] | null
    /**
     * The value to start with, uncontrolled.
     */
    'defaultValue'?: number | [number, number]
    /**
     * Called on every change while dragging or pressing a key.
     */
    'onValueChange'?: (value: never) => void
    /**
     * Called once, when the handle is let go: the moment to save.
     */
    'onValueCommit'?: (value: never) => void
    /**
     * The smallest gap the two handles keep.
     */
    'minDistance'?: number
  }

//#endregion

//#region Constants

/**
 * The handle's size per slider size, read by the position maths.
 */
const SIZE_VAR = { sm: '[--thumb:--spacing(3.5)]', md: '[--thumb:--spacing(4)]', lg: '[--thumb:--spacing(5)]' }

/**
 * A small notch on the track.
 */
const MARK = 'pointer-events-none absolute top-1/2 size-1 -translate-x-1/2 -translate-y-1/2 rounded-full rtl:translate-x-1/2'

//#endregion

//#region Styles

/**
 * The pressable area: as tall as the handle, so the thin track is easy to hit.
 */
const area = cva('relative flex w-full items-center touch-none select-none', {
  variants: {
    size: { sm: `h-3.5 ${SIZE_VAR.sm}`, md: `h-4 ${SIZE_VAR.md}`, lg: `h-5 ${SIZE_VAR.lg}` },
    disabled: { true: 'cursor-not-allowed', false: 'cursor-pointer' },
  },
  defaultVariants: { size: 'md', disabled: false },
})

/**
 * The bar behind the filled part.
 */
const track = cva('relative w-full overflow-hidden bg-separator-secondary', {
  variants: {
    size: { sm: 'h-1', md: 'h-1.5', lg: 'h-2' },
    radius: { none: 'rounded-none', sm: 'rounded-xs', md: 'rounded-sm', lg: 'rounded-md', rounded: 'rounded-full' },
  },
  defaultVariants: { size: 'md', radius: 'sm' },
})

/**
 * The filled part, in the state colour.
 */
const fill = cva('absolute', {
  variants: {
    state: {
      default: 'bg-eclipse dark:bg-snow',
      brand: 'bg-brand',
      error: 'bg-error',
      success: 'bg-success',
      warning: 'bg-warning',
      info: 'bg-info',
    },
  },
  defaultVariants: { state: 'default' },
})

/**
 * A handle.
 */
const thumb = cva(
  [
    'absolute top-1/2 size-(--thumb) -translate-y-1/2 border-2 bg-white shadow-sm',
    // hover and press: a soft halo of the state colour; focus: the 2px ring of every control
    'transition-[box-shadow,scale] duration-120 hover:duration-150',
    'motion-safe:in-data-dragging:focus:scale-110',
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid focus-visible:outline-foreground-primary',
    'aria-disabled:shadow-none aria-disabled:hover:ring-0',
  ],
  {
    variants: {
      state: {
        default: 'border-eclipse hover:ring-4 ring-eclipse/15 dark:border-snow dark:ring-snow/20',
        brand: 'border-brand hover:ring-4 ring-brand/20',
        error: 'border-error hover:ring-4 ring-error/20',
        success: 'border-success hover:ring-4 ring-success/20',
        warning: 'border-warning hover:ring-4 ring-warning/20',
        info: 'border-info hover:ring-4 ring-info/20',
      },
      radius: { none: 'rounded-none', sm: 'rounded-xs', md: 'rounded-sm', lg: 'rounded-md', rounded: 'rounded-full' },
    },
    defaultVariants: { state: 'default', radius: 'sm' },
  }
)

//#endregion

//#region Helpers

/**
 * Tells which way an element's text runs.
 *
 * @param el The element.
 * @returns `true` for right-to-left text, `false` for left-to-right.
 */
const isRtl = (el: Element) => getComputedStyle(el).direction === 'rtl'

/**
 * Keeps a number between two limits.
 *
 * @param v The number.
 * @param lo The lowest it can be.
 * @param hi The highest it can be.
 * @returns The number, or the limit it passed.
 */
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/**
 * Gives a slider one value and a range two, whatever it was handed.
 * A single number becomes a range from it to `max`, and a range given to a slider keeps its first value. Every value is
 * kept within the track.
 *
 * @param v The value or values handed in.
 * @param range `true` for a range, `false` for a slider.
 * @param min The start of the track.
 * @param max The end of the track.
 * @returns One value for a slider, two in order for a range.
 */
const toList = (v: number | number[] | null | undefined, range: boolean, min: number, max: number): number[] => {
  const list = (
    Array.isArray(v) ? v
    : typeof v === 'number' ? [v]
    : [])
    .filter((n) => Number.isFinite(n))
    .map((n) => clamp(n, min, max))
  if (!range) return [list[0] ?? min]
  if (list.length >= 2) return [Math.min(list[0], list[1]), Math.max(list[0], list[1])]
  if (list.length === 1) return list[0] < max ? [list[0], max] : [min, list[0]]
  return [min, max]
}

//#endregion
