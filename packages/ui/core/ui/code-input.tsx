'use client'

import { type ComponentProps, type FC, type KeyboardEvent, type MouseEvent, useRef, useState } from 'react'
import { FieldMessage } from './field-message'
import { Label } from './label'
import { latinDigits } from '../utils/digits'
import { useRadius, useSize } from '../utils/theme'
import { tm, cva, type VariantProps } from '../utils/tw-merge'
import { type FieldName, type FieldProps, useValidation } from '../utils/validation'

//#region Component

/**
 * // core/ui/code-input.tsx
 * Figma source: → Code input;
 *
 * A field for a short code, one box per character: the code from an email or a text message, or a PIN.
 *
 * The boxes are drawn; over them lies one real, see-through `<input>`. So a phone can suggest the code it received, a
 * paste fills every box, and a form or a screen reader meets a single field with the whole code.
 *
 * The box being typed in holds a caret, or its character selected, so typing replaces it. Characters that don't belong,
 * such as the space in `123 456`, are dropped. Validation works as in Input, and a code that isn't complete is an error.
 *
 * @param props The label and its texts, the length, the rule, the look, and every attribute of `<input>`.
 * @returns The field, with its label and the line under it.
 */
const CodeInput: FC<Props> = ({
  label,
  description,
  error,
  validate,
  length = 6,
  split,
  characters = 'digits',
  mask = false,
  onComplete,
  labels: labelsProp,
  variant,
  state,
  size,
  radius,
  id,
  value,
  defaultValue,
  required,
  disabled,
  className,
  ref,
  onChange,
  onBlur,
  onFocus,
  onInvalid,
  onSelect,
  onKeyDown,
  onClick,
  onPaste,
  ...rest
}) => {
  size = useSize(size)
  radius = useRadius(radius)
  const t = { ...LABELS, ...labelsProp }

  // what the boxes show: the controlled value, or a copy of what is in the field
  const [own, setOwn] = useState(defaultValue ?? '')
  const text = (value ?? own).slice(0, length)

  // the selected part of the field while it has focus
  const [selection, setSelection] = useState<{ start: number; end: number }>()
  const boxes = useRef<HTMLDivElement>(null)

  const { fieldId, message, invalid, field } = useValidation<HTMLInputElement>({
    ...rest,
    id,
    description,
    error,
    rule: (el) => (el.value && el.value.length < length ? t.incomplete : validate?.(el.value)),
    showOn: 'leave',
    ref,
    onChange: (e) => {
      const code = e.currentTarget.value
      setOwn(code)
      onChange?.(e)
      if (code.length === length) onComplete?.(code)
    },
    onBlur: (e) => {
      setSelection(undefined)
      onBlur?.(e)
    },
    onInvalid,
    afterReset: (el) => setOwn(el.value),
  })

  const clean = (typed: string) => latinDigits(typed).replace(NOT[characters], '')

  // a caret before a character selects it, so that typing replaces it; after the last one it stays a caret
  const sync = (el: HTMLInputElement) => {
    if (document.activeElement !== el) return
    let start = el.selectionStart ?? 0
    let end = el.selectionEnd ?? start
    if (start === end && start < el.value.length) {
      end = start + 1
      el.setSelectionRange(start, end)
    }
    setSelection((s) => (s?.start === start && s.end === end ? s : { start, end }))
  }

  const goTo = (el: HTMLInputElement, box: number) => {
    const at = Math.min(Math.max(box, 0), el.value.length)
    el.setSelectionRange(at, at)
    sync(el)
  }

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    onKeyDown?.(e)
    if (e.defaultPrevented || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return
    const el = e.currentTarget
    // the caret after a full code belongs to the last box
    const box = Math.min(el.selectionStart ?? 0, length - 1)
    const to = { ArrowLeft: box - 1, ArrowRight: box + 1, Home: 0, End: el.value.length }[e.key]
    if (to === undefined) return
    e.preventDefault()
    goTo(el, to)
  }

  // the characters in the see-through field don't line up with the boxes, so the box is found by its place
  const handleClick = (e: MouseEvent<HTMLInputElement>) => {
    onClick?.(e)
    const pressed = [...(boxes.current?.querySelectorAll('[data-slot=code-box]') ?? [])].findIndex((box) => {
      const { left, right, top, bottom } = box.getBoundingClientRect()
      return e.clientX >= left && e.clientX <= right && e.clientY >= top && e.clientY <= bottom
    })
    // a click on the label or between two boxes goes to the first empty one
    goTo(e.currentTarget, pressed < 0 ? text.length : pressed)
  }

  const start = selection && Math.min(selection.start, text.length)
  const isActive = (box: number) => {
    if (!selection || start === undefined) return false
    return selection.end > start ? box >= start && box < selection.end : box === Math.min(start, length - 1)
  }

  return (
    <div data-slot='code-input' className={tm('flex w-full flex-col gap-1.5', className)}>
      {label && (
        <Label htmlFor={fieldId} size={size} required={required} disabled={disabled}>
          {label}
        </Label>
      )}

      {/* a code reads from left to right in every language */}
      <div ref={boxes} dir='ltr' data-disabled={disabled || undefined} className='relative flex w-fit gap-1.5 data-disabled:opacity-60'>
        {Array.from({ length }, (_, box) => (
          <span key={box} aria-hidden='true' data-slot='code-box' data-active={isActive(box) || undefined} data-invalid={invalid || undefined} className={tm(styles({ variant, state, size, radius }), !!split && box > 0 && box % split === 0 && 'ms-2.5')}>
            {text[box] ?
              mask ?
                '•'
              : text[box]
            : isActive(box) && <span className='h-[1.2em] w-px animate-pulse bg-current motion-reduce:animate-none' />}
          </span>
        ))}

        <input
          // the browser's own hiding also keeps screen readers from reading a PIN aloud
          type={mask ? 'password' : 'text'}
          inputMode={characters === 'digits' ? 'numeric' : 'text'}
          autoComplete='one-time-code'
          autoCapitalize='none'
          autoCorrect='off'
          spellCheck={false}
          required={required}
          disabled={disabled}
          {...rest}
          {...(value === undefined ? { defaultValue } : { value })}
          {...field}
          onChange={(e) => {
            const el = e.currentTarget
            const code = clean(el.value).slice(0, length)
            if (code !== el.value) {
              // no `maxLength`: it would cut a pasted `123 456` before the space is dropped
              const caret = Math.min(clean(el.value.slice(0, el.selectionStart ?? 0)).length, length)
              el.value = code
              el.setSelectionRange(caret, caret)
            }
            // nothing was left of what was typed
            if (code !== text) field.onChange(e)
            sync(el)
          }}
          onFocus={(e) => {
            sync(e.currentTarget)
            onFocus?.(e)
          }}
          onSelect={(e) => {
            sync(e.currentTarget)
            onSelect?.(e)
          }}
          onKeyDown={handleKeyDown}
          onClick={handleClick}
          onPaste={(e) => {
            onPaste?.(e)
            // a whole code takes the place of what is there, whichever box has the focus
            if (clean(e.clipboardData.getData('text')).length >= length) e.currentTarget.select()
          }}
          // 16px, or iOS zooms in on focus
          className='absolute inset-0 size-full cursor-text text-[16px] opacity-0 disabled:cursor-not-allowed'
        />
      </div>

      <FieldMessage fieldId={fieldId} description={description} error={message} />
    </div>
  )
}
CodeInput.displayName = 'CodeInput'

export { CodeInput }

//#endregion

//#region Types

/**
 * The code input's props, and every attribute of `<input>`.
 */
type Props = Omit<ComponentProps<'input'>, 'prefix' | 'size' | 'children' | 'type' | 'maxLength' | 'minLength' | 'placeholder' | 'value' | 'defaultValue'> &
  VariantProps<typeof styles> &
  FieldProps<string> & {
    /**
     * How many characters the code has; 6 by default.
     */
    length?: number
    /**
     * Leaves a wider gap after every so many boxes: 3 shows six boxes as 3 and 3.
     */
    split?: number
    /**
     * What can be typed: `digits` (the default) or `alphanumeric`, the letters a to z and digits.
     */
    characters?: keyof typeof NOT
    /**
     * Shows dots in place of the characters, for a PIN.
     */
    mask?: boolean
    /**
     * The code, when you keep it yourself.
     */
    value?: string
    /**
     * The code to start with.
     */
    defaultValue?: string
    /**
     * Called with the code each time a change leaves every box filled, to check it without a button.
     */
    onComplete?: (code: string) => void
    /**
     * The words shown; pass the ones to change, such as a translation.
     */
    labels?: Partial<typeof LABELS>
  } & FieldName

//#endregion

//#region Constants

/**
 * The words shown, in English.
 * Pass `labels` to translate them.
 */
const LABELS = {
  /**
   * The error of a code with empty boxes.
   */
  incomplete: 'Enter the whole code.',
}

/**
 * What is dropped from the text, for each kind of code.
 */
const NOT = {
  /**
   * Everything but 0 to 9.
   * Arabic and Persian digits are written as these first.
   */
  digits: /[^0-9]/g,
  /**
   * Everything but a to z, in either case, and 0 to 9.
   */
  alphanumeric: /[^a-z0-9]/gi,
}

//#endregion

//#region Styles

/**
 * One box, as tall as an Input of the same size.
 */
const styles = cva(
  [
    'flex shrink-0 items-center justify-center border font-medium text-field-foreground tabular-nums',
    'transition-[background-color,border-color,box-shadow] duration-120',
    // the active box: the border takes the state colour and a soft 3px ring grows around it
    // the see-through outline is drawn in Windows' high contrast mode, where the ring isn't
    'data-active:z-1 data-active:ring-3 data-active:outline-2 data-active:outline-transparent',
    // invalid wins over every state
    'data-invalid:border-error data-invalid:ring-error/20 data-invalid:data-active:border-error',
  ],
  {
    variants: {
      variant: {
        outline: 'bg-field-background shadow-xs',
        filled: 'bg-surface-secondary data-active:bg-field-focus',
      },
      // `state` colours the border while active; `success`, `warning` and `info` also colour it at rest
      state: { default: null, brand: null, error: null, success: null, warning: null, info: null },
      size: {
        sm: 'size-7 text-sm',
        md: 'size-8 text-base',
        lg: 'size-9 text-lg',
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
      { variant: 'outline', state: ['default', 'brand'], class: 'border-separator-tertiary' },
      { variant: 'filled', state: ['default', 'brand'], class: 'border-transparent' },
      { state: 'default', class: 'data-active:border-eclipse ring-eclipse/15 dark:data-active:border-snow dark:ring-snow/20' },
      { state: 'brand', class: 'data-active:border-brand ring-brand/20' },
      { state: 'error', class: 'border-error ring-error/20' },
      { state: 'success', class: 'border-success ring-success/20' },
      { state: 'warning', class: 'border-warning ring-warning/20' },
      { state: 'info', class: 'border-info ring-info/20' },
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
