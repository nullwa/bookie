'use client'

import { type ComponentProps, type FC, useCallback, useEffect, useId, useLayoutEffect, useState } from 'react'
import { FieldMessage } from './field-message'
import { Label } from './label'
import { useRadius, useSize } from '../utils/theme'
import { tm, cva, type VariantProps } from '../utils/tw-merge'
import { type FieldName, type FieldProps, useValidation } from '../utils/validation'

//#region Component

/**
 * // core/ui/textarea.tsx
 * Figma source: → Textarea;
 *
 * A field for more than one line of text, built like Input: a label, the field, and a hint or an error under it,
 * with the same variants, colour states, sizes, corners and validation.
 *
 * It grows with its text, from `rows` lines up to `maxRows`, then scrolls; turn that off with `autoResize={false}`
 * to get a drag handle instead. With `maxLength`, a counter sits under the field, turns amber near the limit,
 * and is read out as the last characters run out.
 *
 * @param props The label and its texts, the rule, the look, and every attribute of `<textarea>`.
 * @returns The field, with its label and the line under it.
 */
const Textarea: FC<Props> = ({
  label,
  description,
  error,
  validate,
  autoResize = true,
  rows = 3,
  maxRows = 12,
  showCount,
  labels: labelsProp,
  variant,
  state,
  size,
  radius,
  id,
  required,
  disabled,
  maxLength,
  value,
  defaultValue,
  className,
  ref,
  onChange,
  onBlur,
  onInvalid,
  ...rest
}) => {
  size = useSize(size)
  radius = useRadius(radius, 'lg')
  const t = { ...LABELS, ...labelsProp }

  // ─── the count: from the controlled value, or kept here ───────────────────────
  const [typed, setTyped] = useState(() => String(defaultValue ?? '').length)
  const count = value !== undefined ? String(value ?? '').length : typed
  const counting = !!maxLength && (showCount ?? true)
  const left = maxLength ? maxLength - count : 0
  // amber in the last tenth (at least the last 10 characters), red at the limit
  const near = counting && left <= Math.max(10, Math.round(maxLength! * 0.1))

  const countId = `${useId()}-count`
  const { inner, fieldId, message, invalid, field } = useValidation<HTMLTextAreaElement>({
    ...rest,
    // the count is read out with the field, after its hint or error
    'aria-describedby': [counting && countId, rest['aria-describedby']].filter(Boolean).join(' ') || undefined,
    id,
    description,
    error,
    'rule': validate && ((el) => validate(el.value)),
    'showOn': 'leave',
    ref,
    'onChange': (e) => {
      setTyped(e.currentTarget.value.length)
      fit()
      onChange?.(e)
    },
    onBlur,
    onInvalid,
    'afterReset': (el) => {
      setTyped(el.value.length)
      fit()
    },
  })

  // ─── the height: the text's own, between `rows` and `maxRows` lines ───────────
  const fit = useCallback(() => {
    const el = inner.current
    if (!el || !autoResize) return
    const cs = getComputedStyle(el)
    const line = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.5
    const frame = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom) + parseFloat(cs.borderTopWidth) + parseFloat(cs.borderBottomWidth)
    const lo = line * rows + frame
    const hi = maxRows ? line * Math.max(rows, maxRows) + frame : Infinity
    // measured from nothing, so it shrinks when lines go too
    el.style.height = '0px'
    const needed = el.scrollHeight + parseFloat(cs.borderTopWidth) + parseFloat(cs.borderBottomWidth)
    el.style.height = `${Math.min(Math.max(needed, lo), hi)}px`
    // past `maxRows` it scrolls; under it, no scrollbar flickers in
    el.style.overflowY = needed > hi ? 'auto' : 'hidden'
  }, [inner, autoResize, rows, maxRows])

  // on every value from outside, and when the width changes (the same text wraps onto other lines)
  useLayoutEffect(fit, [fit, value])
  useEffect(() => {
    const el = inner.current
    if (!el || !autoResize || typeof ResizeObserver === 'undefined') return
    let width = el.offsetWidth
    const observer = new ResizeObserver(() => {
      if (el.offsetWidth === width) return
      width = el.offsetWidth
      fit()
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [inner, fit, autoResize])

  return (
    <div data-slot='textarea' className={tm('flex w-full flex-col gap-1.5', className)}>
      {label && (
        <Label htmlFor={fieldId} size={size} required={required} disabled={disabled}>
          {label}
        </Label>
      )}

      <textarea
        rows={rows}
        required={required}
        disabled={disabled}
        maxLength={maxLength}
        value={value}
        defaultValue={defaultValue}
        {...rest}
        data-invalid={invalid || undefined}
        {...field}
        className={tm(
          styles({ variant, state, size, radius }),
          // growing on its own needs no handle; a fixed one can be dragged taller
          autoResize ? 'resize-none' : 'resize-y'
        )}
      />

      {(message || description || counting) && (
        // the hint (or the error) on the left, the count on the right
        <div className='flex items-start justify-between gap-3'>
          {message || description ?
            <FieldMessage fieldId={fieldId} description={description} error={message} />
          : <span />}

          {counting && (
            <span id={countId} className={tm('shrink-0 text-sm text-foreground-muted tabular-nums transition-colors duration-150', near && 'text-warning-alt-foreground', left <= 0 && 'text-error-alt-foreground', disabled && 'opacity-60')}>
              {count}/{maxLength}
            </span>
          )}
        </div>
      )}

      {/* read out, never shown: how many characters are left, once they start running out */}
      {counting && (
        <span aria-live='polite' className='sr-only'>
          {near ?
            left <= 0 ?
              t.limitReached
            : t.charactersLeft(left)
          : ''}
        </span>
      )}
    </div>
  )
}
Textarea.displayName = 'Textarea'

export { Textarea }

//#endregion

//#region Types

/**
 * The textarea's props, and every attribute of `<textarea>`.
 */
type Props = Omit<ComponentProps<'textarea'>, 'children'> &
  VariantProps<typeof styles> &
  FieldProps<string> & {
    /**
     * Grows with the text, from `rows` to `maxRows` lines, then scrolls. Default `true`; `false` gives a drag handle.
     */
    autoResize?: boolean
    /**
     * The lines it shows at the least. Default 3.
     */
    rows?: number
    /**
     * The lines it grows to before it scrolls, with `autoResize`. Default 12.
     */
    maxRows?: number
    /**
     * The "42/500" count under the field; on by default when there's a `maxLength`.
     */
    showCount?: boolean
    /**
     * The words it reads out, for other languages.
     */
    labels?: Partial<typeof LABELS>
  } & FieldName

//#endregion

//#region Constants

/**
 * The words read out as the limit nears, in English.
 * Pass `labels` to translate them.
 */
const LABELS = {
  /**
   * Read out when no characters are left.
   */
  limitReached: 'Character limit reached.',
  /**
   * Read out as the last characters run out.
   *
   * @param left How many are left.
   * @returns The sentence: `3 characters left.`
   */
  charactersLeft: (left: number) => `${left} character${left === 1 ? '' : 's'} left.`,
}

//#endregion

//#region Styles

/**
 * The field of `Input`, taller.
 * It has the same look, colours, focus ring and corners.
 */
const styles = cva(
  [
    'block w-full min-w-0 border text-field-foreground outline-none placeholder:text-field-placeholder',
    // 150ms in on hover, 120ms out; the focus ring comes in with the border
    'transition-[background-color,border-color,box-shadow] duration-120 hover:duration-150',
    // focus: the border takes the state colour and a soft 3px ring grows around it
    'focus-visible:ring-3',
    // invalid wins over every state
    'data-invalid:border-error data-invalid:ring-error/20 data-invalid:focus-visible:border-error',
    'disabled:cursor-not-allowed disabled:opacity-60',
  ],
  {
    variants: {
      variant: {
        outline: 'bg-field-background shadow-xs',
        filled: 'bg-surface-secondary hover:bg-field-hover focus-visible:bg-field-focus',
      },
      // `state` colours the border while focused; `success`, `warning` and `info` also colour it at rest
      state: { default: null, brand: null, error: null, success: null, warning: null, info: null },
      size: {
        sm: 'px-2 py-1.5 text-sm',
        md: 'px-2.5 py-2 text-base',
        lg: 'px-3 py-2.5 text-base',
      },
      radius: {
        none: 'rounded-none',
        sm: 'rounded-sm',
        md: 'rounded-md',
        lg: 'rounded-lg',
      },
    },
    compoundVariants: [
      // a neutral field: a grey border that darkens on hover (outline), or none at all (filled)
      { variant: 'outline', state: ['default', 'brand'], class: 'border-separator-tertiary hover:not-data-invalid:not-focus-visible:border-foreground-muted' },
      { variant: 'filled', state: ['default', 'brand'], class: 'border-transparent' },
      // ─── state: default (dark in light mode, light in dark mode) ──────────────
      { state: 'default', class: 'focus-visible:border-eclipse ring-eclipse/15 dark:focus-visible:border-snow dark:ring-snow/20' },
      // ─── state: brand ─────────────────────────────────────────────────────────
      { state: 'brand', class: 'focus-visible:border-brand ring-brand/20' },
      // ─── states that also colour the resting border ───────────────────────────
      { state: 'error', class: 'border-error hover:not-focus-visible:border-error-hover ring-error/20' },
      { state: 'success', class: 'border-success hover:not-data-invalid:not-focus-visible:border-success-hover ring-success/20' },
      { state: 'warning', class: 'border-warning hover:not-data-invalid:not-focus-visible:border-warning-hover ring-warning/20' },
      { state: 'info', class: 'border-info hover:not-data-invalid:not-focus-visible:border-info-hover ring-info/20' },
    ],
    defaultVariants: {
      variant: 'outline',
      state: 'default',
      size: 'md',
      radius: 'sm',
    },
  }
)

//#endregion
