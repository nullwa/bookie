'use client'

import { type ComponentProps, type FC, type ReactNode, useCallback, useEffect, useRef, useState } from 'react'
import { FieldMessage } from './field-message'
import { Label } from './label'
import { useRadius, useSize } from '../utils/theme'
import { tm, cva, type VariantProps } from '../utils/tw-merge'
import { type FieldName, type FieldProps, useValidation } from '../utils/validation'

//#region Component

/**
 * // core/ui/input.tsx
 * Figma source: → Input;
 *
 * A text field with a label, a hint, a prefix and a suffix, sized and rounded like a Button so they line up.
 *
 * Validation is the browser's own (`required`, `type='email'`, `min`, `pattern`…) plus an optional `validate`
 * function. The message shows under the field once the person has typed and left it, or tried to submit the form,
 * and clears as soon as the value is fixed. A `type='number'` field gets − and + buttons, and a `type='password'` field
 * one that shows what was typed.
 *
 * @param props The label and its texts, the rule, the look, and every attribute of `<input>`.
 * @returns The field, with its label and the line under it.
 */
const Input: FC<Props> = ({
  label,
  description,
  error,
  validate,
  prefix,
  suffix,
  loading,
  stepper,
  reveal = true,
  labels: labelsProp,
  variant,
  state,
  size,
  radius,
  type = 'text',
  id,
  required,
  disabled,
  className,
  ref,
  onChange,
  onBlur,
  onInvalid,
  ...rest
}) => {
  size = useSize(size)
  radius = useRadius(radius)
  const t = { ...LABELS, ...labelsProp }

  // number fields: − and +, disabled at `min` and `max`
  const isNumber = type === 'number'
  const showStepper = isNumber && (stepper ?? true)
  const [bounds, setBounds] = useState({ atMin: false, atMax: false })
  const updateBounds = (el: HTMLInputElement) => {
    if (!showStepper) return
    const value = el.valueAsNumber
    const atMin = el.min !== '' && !Number.isNaN(value) && value <= Number(el.min)
    const atMax = el.max !== '' && !Number.isNaN(value) && value >= Number(el.max)
    setBounds((b) => (b.atMin === atMin && b.atMax === atMax ? b : { atMin, atMax }))
  }

  // password fields: a button that shows what was typed
  const isPassword = type === 'password'
  const showReveal = isPassword && reveal
  const [revealed, setRevealed] = useState(false)
  const shown = showReveal && revealed

  const { inner, fieldId, message, invalid, field } = useValidation<HTMLInputElement>({
    ...rest,
    id,
    description,
    error,
    rule: validate && ((el) => validate(el.value)),
    showOn: 'leave',
    ref,
    onChange: (e) => {
      updateBounds(e.currentTarget)
      onChange?.(e)
    },
    onBlur,
    onInvalid,
    afterReset: (el) => {
      updateBounds(el)
      setRevealed(false)
    },
  })

  // hidden again once the form is sent, so the password isn't left on the screen
  useEffect(() => {
    const form = inner.current?.form
    if (!shown || !form) return
    const hide = () => setRevealed(false)
    form.addEventListener('submit', hide)
    return () => form.removeEventListener('submit', hide)
  }, [inner, shown])

  // after every render for a controlled value, and on every input (below) for an uncontrolled one
  useEffect(() => {
    if (inner.current) updateBounds(inner.current)
  })

  // press and hold repeats: one step at once, then every 60ms after 400ms
  const timer = useRef<number>(undefined)
  const stop = useCallback(() => window.clearTimeout(timer.current), [])
  useEffect(() => stop, [stop])

  const step = (direction: 1 | -1) => {
    const el = inner.current
    if (!el || el.disabled || el.readOnly) return stop()
    const before = el.value
    if (direction > 0) el.stepUp()
    else el.stepDown()
    // at a bound the value doesn't move: stop repeating
    if (el.value === before) return stop()
    // stepUp() doesn't fire events: send one, so React's onChange and form listeners hear it
    el.dispatchEvent(new Event('input', { bubbles: true }))
    el.dispatchEvent(new Event('change', { bubbles: true }))
  }

  const press = (direction: 1 | -1) => (e: { button: number }) => {
    if (e.button !== 0) return
    step(direction)
    stop()
    timer.current = window.setTimeout(function repeat() {
      step(direction)
      timer.current = window.setTimeout(repeat, 60)
    }, 400)
    window.addEventListener('pointerup', stop, { once: true })
    window.addEventListener('pointercancel', stop, { once: true })
  }

  return (
    <div data-slot='input' className={tm('flex w-full flex-col gap-1.5', className)}>
      {label && (
        <Label htmlFor={fieldId} size={size} required={required} disabled={disabled}>
          {label}
        </Label>
      )}

      <div
        data-invalid={invalid || undefined}
        data-disabled={disabled || undefined}
        className={tm(styles({ variant, state, size, radius }), (showStepper || showReveal) && 'pe-0')}
        // a click on the prefix, the suffix or the padding puts the cursor in the field
        onMouseDown={(e) => {
          if (e.target === inner.current || (e.target as HTMLElement).closest('button')) return
          e.preventDefault()
          inner.current?.focus()
        }}>
        {prefix && <span className={AFFIX}>{prefix}</span>}

        <input
          type={shown ? 'text' : type}
          // a shown password is still a password: no spell check, which can send it to a server, and no capitals
          {...(isPassword && { spellCheck: false, autoCapitalize: 'none', autoCorrect: 'off' })}
          required={required}
          disabled={disabled}
          {...rest}
          {...field}
          className={tm(
            'h-full min-w-0 flex-1 bg-transparent text-field-foreground outline-none placeholder:text-field-placeholder disabled:cursor-not-allowed',
            // the browser's own spin buttons are replaced by the stepper
            isNumber && 'tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none',
            // Edge draws an eye of its own, also when ours is left out
            isPassword && '[&::-ms-reveal]:hidden'
          )}
        />

        {loading ?
          <span className={AFFIX} role='status' aria-label={t.loading}>
            <Spinner />
          </span>
        : suffix && <span className={AFFIX}>{suffix}</span>}

        {showStepper && (
          // not tab stops: in the field, the arrow keys already step the value
          <span className='flex h-full rounded-e-[inherit]'>
            <FieldButton tabIndex={-1} aria-label={t.decrease} disabled={disabled || bounds.atMin} onPointerDown={press(-1)}>
              <path d='M4 8h8' />
            </FieldButton>
            <FieldButton tabIndex={-1} aria-label={t.increase} disabled={disabled || bounds.atMax} onPointerDown={press(1)}>
              <path d='M4 8h8M8 4v8' />
            </FieldButton>
          </span>
        )}

        {showReveal && (
          // the name stays the same and `aria-pressed` says whether it's shown
          <FieldButton aria-label={t.reveal} aria-pressed={shown} aria-controls={fieldId} disabled={disabled} onClick={() => setRevealed(!shown)}>
            <path d='M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8Z' />
            <circle cx='8' cy='8' r='2' />
            {shown && <path d='m2.5 2.5 11 11' />}
          </FieldButton>
        )}
      </div>

      <FieldMessage fieldId={fieldId} description={description} error={message} />
    </div>
  )
}
Input.displayName = 'Input'

export { Input }

//#endregion

//#region Types

/**
 * The input's props, and every attribute of `<input>`.
 */
type Props = Omit<ComponentProps<'input'>, 'prefix' | 'size' | 'children'> &
  VariantProps<typeof styles> &
  FieldProps<string> & {
    /**
     * An icon or text inside the field, before the value: a search icon, "https://".
     */
    prefix?: ReactNode
    /**
     * An icon, text or small button inside the field, after the value: "kg", a clear button.
     */
    suffix?: ReactNode
    /**
     * A spinner in place of the suffix, while a value is being checked.
     */
    loading?: boolean
    /**
     * − and + buttons on a `type='number'` field; on by default.
     */
    stepper?: boolean
    /**
     * A button that shows and hides the value of a `type='password'` field; on by default.
     */
    reveal?: boolean
    /**
     * The words shown or read out by screen readers; pass the ones to change, such as a translation.
     */
    labels?: Partial<typeof LABELS>
  } & FieldName

//#endregion

//#region Constants

/**
 * The words read out by screen readers, in English.
 * Pass `labels` to translate them.
 */
const LABELS = {
  /**
   * The spinner's name, while `loading`.
   */
  loading: 'Loading',
  /**
   * The − button of a number field.
   */
  decrease: 'Decrease',
  /**
   * The + button of a number field.
   */
  increase: 'Increase',
  /**
   * The button of a password field that shows what was typed.
   */
  reveal: 'Show password',
}

//#endregion

//#region Styles

/**
 * The prefix and the suffix.
 * Muted and never squeezed, with icons sized by the field.
 */
const AFFIX = 'flex shrink-0 items-center text-foreground-muted select-none'

/**
 * The field's frame, which holds the input, its prefix and suffix, and the buttons at its end.
 */
const styles = cva(
  [
    'relative flex w-full items-center gap-2 cursor-text border [&_svg]:shrink-0',
    // 150ms in on hover, 120ms out; the focus ring comes in with the border
    'transition-[background-color,border-color,box-shadow] duration-120 hover:duration-150',
    // focus: the border takes the state colour and a soft 3px ring grows around it
    'has-[input:focus-visible]:ring-3',
    // invalid wins over every state
    'data-invalid:border-error data-invalid:ring-error/20 data-invalid:has-[input:focus-visible]:border-error',
    'data-disabled:cursor-not-allowed data-disabled:opacity-60',
  ],
  {
    variants: {
      variant: {
        outline: 'bg-field-background shadow-xs',
        filled: 'bg-surface-secondary hover:bg-field-hover has-[input:focus-visible]:bg-field-focus',
      },
      // `state` colours the border while focused; `success`, `warning` and `info` also colour it at rest
      state: { default: null, brand: null, error: null, success: null, warning: null, info: null },
      size: {
        sm: 'h-7 px-2 text-sm [&_svg]:size-3.5',
        md: 'h-8 px-2.5 text-base [&_svg]:size-4',
        lg: 'h-9 px-3 text-base [&_svg]:size-4.5',
      },
      radius: {
        none: 'rounded-none',
        sm: 'rounded-sm',
        md: 'rounded-md',
        lg: 'rounded-lg',
        rounded: 'rounded-full',
      },
    },
    compoundVariants: [
      // a neutral field: a grey border that darkens on hover (outline), or none at all (filled)
      { variant: 'outline', state: ['default', 'brand'], class: 'border-separator-tertiary hover:not-data-invalid:not-has-[input:focus-visible]:border-foreground-muted' },
      { variant: 'filled', state: ['default', 'brand'], class: 'border-transparent' },

      // ─── state: default (dark in light mode, light in dark mode) ──────────────
      { state: 'default', class: 'has-[input:focus-visible]:border-eclipse ring-eclipse/15 dark:has-[input:focus-visible]:border-snow dark:ring-snow/20' },
      // ─── state: brand ─────────────────────────────────────────────────────────
      { state: 'brand', class: 'has-[input:focus-visible]:border-brand ring-brand/20' },
      // ─── states that also colour the resting border ───────────────────────────
      { state: 'error', class: 'border-error hover:not-has-[input:focus-visible]:border-error-hover ring-error/20' },
      { state: 'success', class: 'border-success hover:not-data-invalid:not-has-[input:focus-visible]:border-success-hover ring-success/20' },
      { state: 'warning', class: 'border-warning hover:not-data-invalid:not-has-[input:focus-visible]:border-warning-hover ring-warning/20' },
      { state: 'info', class: 'border-info hover:not-data-invalid:not-has-[input:focus-visible]:border-info-hover ring-info/20' },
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

//#region Helpers

/**
 * A button at the end of the field: − and + on a number, the eye on a password.
 * It is as tall as the field, and a press leaves the cursor where it was.
 *
 * @param props The icon's paths as `children`, and every attribute of `<button>`, with the name it needs.
 * @returns The button.
 */
const FieldButton = ({ children, ...rest }: ComponentProps<'button'> & { 'aria-label': string }) => (
  <button
    type='button'
    // keep focus (and the cursor) in the field
    onMouseDown={(e) => e.preventDefault()}
    className={tm(
      'flex aspect-square h-full shrink-0 cursor-pointer items-center justify-center border-s border-separator-secondary text-foreground-muted',
      'transition-[color,background-color] duration-120 hover:bg-field-hover hover:text-foreground-primary hover:duration-150 active:duration-90',
      'outline-none focus-visible:text-foreground-primary focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-solid focus-visible:outline-current',
      'disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent',
      // the last button takes the field's outer corners
      'last:rounded-e-[inherit]'
    )}
    {...rest}>
    <svg viewBox='0 0 16 16' fill='none' stroke='currentColor' strokeWidth='1.5' strokeLinecap='round' strokeLinejoin='round' aria-hidden='true' className='size-[1em]'>
      {children}
    </svg>
  </button>
)

/**
 * The spinner shown while `loading`.
 *
 * @returns The icon.
 */
const Spinner = () => (
  <svg className='size-[1.15em] animate-spin' viewBox='0 0 24 24' fill='none' aria-hidden='true'>
    <circle cx='12' cy='12' r='9' stroke='currentColor' strokeWidth='3' opacity='.25' />
    <path d='M21 12a9 9 0 0 0-9-9' stroke='currentColor' strokeWidth='3' strokeLinecap='round' />
  </svg>
)

//#endregion
