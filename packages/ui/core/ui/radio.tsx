'use client'

import { type ChangeEvent, type ComponentProps, type FC, type FormEvent, createContext, useContext, useEffect, useId, useImperativeHandle, useMemo, useRef, useState } from 'react'
import { CARD, CARD_VARIANTS, type ChoiceName, ChoiceText, FOCUS, INPUT, labelledBy, ROW } from './checkbox'
import { FieldMessage, type FieldTexts, messageId } from './field-message'
import { Label } from './label'
import { useRadius, useSize } from '../utils/theme'
import { tm, cva, type VariantProps } from '../utils/tw-merge'

//#region Component

/**
 * // core/ui/radio.tsx
 * Figma source: → Radio;
 *
 * The set a {@link Radio} belongs to.
 * It gives its radios one `name` and one value, passes its look down, and checks the pick for the form.
 *
 * @param props The label and its texts, the value, the rule, the look, and every attribute of `<div>`.
 * @returns The group, with its label and messages if it has any.
 */
const RadioGroup: FC<GroupProps> = ({ name, value, defaultValue, onValueChange, disabled, label, description, error, validate, required, orientation = 'vertical', variant, placement, state, size, radius, ref, className, children, ...rest }) => {
  size = useSize(size)
  radius = useRadius(radius, 'lg')
  const autoName = useId()
  const groupName = name ?? autoName
  const shared = useMemo(() => ({ name: groupName, value, defaultValue, onValueChange, disabled, required, variant, placement, state, size, radius }), [groupName, value, defaultValue, onValueChange, disabled, required, variant, placement, state, size, radius])

  // ─── validation: the browser's `required`, plus `validate`; the message shows after a pick or a submit ───
  const box = useRef<HTMLDivElement>(null)
  // the group reads its own ref, so one passed in is given the same element
  useImperativeHandle(ref, () => box.current!)
  const [message, setMessage] = useState<string>()
  const radios = () => [...(box.current?.querySelectorAll<HTMLInputElement>('input[type=radio]') ?? [])]
  const check = () => {
    const all = radios()
    const picked = all.find((r) => r.checked)?.value
    // the rule's message goes on every radio, so the form sees the group as one invalid field
    if (validate) for (const r of all) r.setCustomValidity(validate(picked) ?? '')
    const first = all[0]
    return !first || first.validity.valid ? undefined : first.validationMessage
  }
  // a message already showing follows a value set from outside too, such as a cleared one
  useEffect(() => {
    const next = check()
    setMessage((shown) => (shown === undefined ? shown : next))
  })
  useEffect(() => {
    const form = radios()[0]?.form
    if (!form) return
    const reset = () => setMessage(undefined)
    form.addEventListener('reset', reset)
    return () => form.removeEventListener('reset', reset)
  }, [])
  // the browser fires `invalid` on every radio of the group: one message, focus on the first
  const onInvalidCapture = (e: FormEvent<HTMLDivElement>) => {
    e.preventDefault()
    const el = e.target as HTMLInputElement
    setMessage(el.validationMessage)
    if (el.form?.querySelector(':invalid') === el) el.focus()
  }
  const onChangeCapture = () => requestAnimationFrame(() => setMessage(check()))

  const shown = error ?? message
  const labelId = `${groupName}-label`
  const framed = label || description || required || error !== undefined || validate

  const field = (
    <div
      ref={box}
      role='radiogroup'
      aria-orientation={orientation ?? undefined}
      aria-disabled={disabled || undefined}
      aria-required={required || undefined}
      aria-invalid={shown ? true : undefined}
      aria-labelledby={label ? labelId : undefined}
      aria-describedby={messageId(groupName, { description, error: shown })}
      data-slot='radio-group'
      onInvalidCapture={onInvalidCapture}
      onChangeCapture={onChangeCapture}
      className={tm(group({ orientation, variant }), className)}
      {...rest}>
      {children}
    </div>
  )

  return (
    <RadioContext.Provider value={shared}>
      {framed ?
        // a label above, a hint or an error under: laid out like Input
        <div data-slot='radio-field' className='flex w-full flex-col gap-1.5'>
          {label && (
            <Label as='span' id={labelId} size={size} required={required} disabled={disabled}>
              {label}
            </Label>
          )}
          {field}
          <FieldMessage fieldId={groupName} description={description} error={shown} />
        </div>
      : field}
    </RadioContext.Provider>
  )
}
RadioGroup.displayName = 'RadioGroup'

/**
 * Picks exactly one option from a set.
 * Radios work as a group: wrap them in a {@link RadioGroup}.
 *
 * A real `<input type='radio'>` sits invisibly over the circle, so clicks, arrow keys, forms and screen readers all work
 * natively; the circle only draws its state.
 *
 * @param props The value, the label and its description, the look, and every attribute of `<input>`.
 * @returns The radio and its label.
 */
const Radio: FC<Props> = ({ value, label, description, variant, placement, state, size, radius, id, name, checked, defaultChecked, disabled, onChange, className, ...rest }) => {
  // inside a RadioGroup, props left out fall back to the group's (empty everywhere else)
  const ctx = useContext(RadioContext)
  variant ??= ctx.variant
  placement ??= ctx.placement
  state ??= ctx.state
  size = useSize(size ?? ctx.size)
  radius = useRadius(radius ?? ctx.radius, 'lg')

  const autoId = useId()
  const inputId = id ?? autoId

  // a controlled group decides which radio is checked; an uncontrolled one only sets the first pick
  const isChecked = checked ?? (ctx.value !== undefined ? ctx.value === value : undefined)
  const isDefault = defaultChecked ?? (ctx.defaultValue !== undefined ? ctx.defaultValue === value : undefined)

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    onChange?.(event)
    if (event.target.checked) ctx.onValueChange?.(value)
  }

  return (
    <label htmlFor={inputId} data-slot='radio' className={tm(root({ variant, placement, state, size, radius }), className)}>
      {/* one line tall, so the circle stays centred on the first line of the label */}
      <span className='flex h-lh shrink-0 items-center'>
        {/* a card draws the focus ring around itself, so the circle doesn't draw a second one */}
        <span className={tm(circle({ state, size }), variant !== 'card' && FOCUS)}>
          <input
            id={inputId}
            type='radio'
            name={name ?? ctx.name}
            value={value}
            checked={isChecked}
            defaultChecked={isChecked === undefined ? isDefault : undefined}
            disabled={disabled ?? ctx.disabled}
            required={rest.required ?? ctx.required}
            onChange={handleChange}
            aria-describedby={messageId(inputId, { description })}
            className={tm(INPUT, 'rounded-full')}
            {...rest}
            aria-labelledby={labelledBy(inputId, { ...rest, label })}
          />
          <Dot />
        </span>
      </span>

      <ChoiceText fieldId={inputId} label={label} description={description} />
    </label>
  )
}
Radio.displayName = 'Radio'

export { Radio, RadioGroup }

//#endregion

//#region Types

/**
 * The look a group passes down to its radios.
 */
type Look = VariantProps<typeof circle> & Pick<VariantProps<typeof root>, 'variant' | 'placement' | 'radius'>

/**
 * One radio's props, and every attribute of `<input>`.
 */
type Props = Omit<ComponentProps<'input'>, 'type' | 'size' | 'value' | 'children'> &
  Look & {
    /**
     * The value the group reports when this radio is picked.
     */
    value: string
  } & Pick<FieldTexts, 'description'> &
  ChoiceName

/**
 * The group's props, and every attribute of `<div>`.
 */
type GroupProps = Omit<ComponentProps<'div'>, 'defaultValue' | 'onChange'> &
  Look &
  Pick<VariantProps<typeof group>, 'orientation'> &
  FieldTexts & {
    /**
     * Shared by every radio in the group; generated when left out.
     */
    name?: string
    /**
     * The picked value, for a controlled group.
     */
    value?: string
    /**
     * The value picked at first, for an uncontrolled group.
     */
    defaultValue?: string
    /**
     * Called with the value of the radio the user picks.
     */
    onValueChange?: (value: string) => void
    /**
     * Disables every radio in the group.
     */
    disabled?: boolean
    /**
     * A label above the group, which also names it for screen readers.
     */
    label?: string
    /**
     * One radio must be picked before the form submits.
     */
    required?: boolean
    /**
     * Your own rule, given the picked value.
     * Return a message to block the form, or nothing to accept it.
     */
    validate?: (value: string | undefined) => string | undefined | null
  }

/**
 * What a group gives its radios.
 */
type RadioDefaults = Look & Pick<GroupProps, 'name' | 'value' | 'defaultValue' | 'onValueChange' | 'disabled' | 'required'>

//#endregion

//#region Context

/**
 * Carries the group's name, value and look to its radios.
 * Empty outside a group.
 */
const RadioContext = createContext<RadioDefaults>({})

//#endregion

//#region Styles

/**
 * The group's layout.
 */
const group = cva('flex', {
  variants: {
    orientation: {
      vertical: 'flex-col gap-3',
      horizontal: 'flex-row flex-wrap gap-x-6 gap-y-3',
    },
    variant: { default: null, card: null },
  },
  compoundVariants: [
    // cards sit closer together, and share a row equally
    { orientation: 'vertical', variant: 'card', class: 'gap-2' },
    { orientation: 'horizontal', variant: 'card', class: 'gap-2 *:flex-1' },
  ],
  defaultVariants: { orientation: 'vertical', variant: 'default' },
})

/**
 * The row, plain or as a card.
 * `group/radio` lets the parts inside follow its hover.
 */
const root = cva(['group/radio', ROW], {
  variants: {
    variant: {
      default: 'w-fit',
      card: [
        ...CARD,
        // unchecked only: a checked card keeps its state border
        'hover:[&:not(:has(:checked))]:border-separator-tertiary',
      ],
    },
    // where the circle sits: before the label, or after it
    placement: {
      start: null,
      end: 'flex-row-reverse',
    },
    state: { default: null, brand: null, error: null, success: null, warning: null, info: null },
    size: {
      sm: 'text-sm',
      md: 'text-base',
      lg: 'text-base gap-2.5',
    },
    // the card's corners: the circle is always round
    radius: { none: null, sm: null, md: null, lg: null },
  },
  compoundVariants: [
    ...CARD_VARIANTS,
    // an invalid card shows the error border while unchecked
    { variant: 'card', class: '[&:has([aria-invalid=true]):not(:has(:checked))]:border-error' },
  ],
  defaultVariants: { variant: 'default', placement: 'start', state: 'default', size: 'md', radius: 'sm' },
})

/**
 * The circle.
 * Its dot's colour is set in every state, so a shrinking dot keeps it.
 */
const circle = cva(
  [
    'group/circle relative flex shrink-0 items-center justify-center rounded-full',
    'border border-separator-tertiary bg-surface shadow-xs',
    // 150ms in on hover, 120ms out
    'transition-[background-color,border-color,box-shadow] duration-120 group-hover/radio:duration-150',
    // unchecked only: a checked circle keeps the border of its fill
    'group-hover/radio:[&:not(:has(:checked))]:border-foreground-muted',
    // an invalid field shows the error border while unchecked
    '[&:has([aria-invalid=true]):not(:has(:checked))]:border-error',
    // checked: filled like a solid button
    'has-checked:shadow-skeuomorphic',
  ],
  {
    variants: {
      state: { default: null, brand: null, error: null, success: null, warning: null, info: null },
      size: {
        sm: 'size-3.5',
        md: 'size-4',
        lg: 'size-5',
      },
    },
    compoundVariants: [
      // the dot colour (text) is set in every state, not only when checked, so a shrinking dot keeps its colour
      // ─── state: default (dark in light mode, light in dark mode) ──────────────
      {
        state: 'default',
        class: 'has-checked:bg-eclipse has-checked:border-eclipse text-snow dark:has-checked:bg-snow dark:has-checked:border-snow dark:text-eclipse group-hover/radio:has-checked:bg-eclipse/90 dark:group-hover/radio:has-checked:bg-snow/90',
      },
      // ─── state: brand ─────────────────────────────────────────────────────────
      { state: 'brand', class: 'has-checked:bg-brand has-checked:border-brand text-brand-foreground group-hover/radio:has-checked:bg-brand-hover' },
      // ─── state: error ─────────────────────────────────────────────────────────
      { state: 'error', class: 'has-checked:bg-error has-checked:border-error text-error-foreground group-hover/radio:has-checked:bg-error-hover' },
      // ─── state: success ───────────────────────────────────────────────────────
      { state: 'success', class: 'has-checked:bg-success has-checked:border-success text-success-foreground group-hover/radio:has-checked:bg-success-hover' },
      // ─── state: warning ───────────────────────────────────────────────────────
      { state: 'warning', class: 'has-checked:bg-warning has-checked:border-warning text-warning-foreground group-hover/radio:has-checked:bg-warning-hover' },
      // ─── state: info ──────────────────────────────────────────────────────────
      { state: 'info', class: 'has-checked:bg-info has-checked:border-info text-info-foreground group-hover/radio:has-checked:bg-info-hover' },
    ],
    defaultVariants: {
      state: 'default',
      size: 'md',
    },
  }
)

//#endregion

//#region Helpers

/**
 * The dot of a picked radio.
 * It grows from the centre when picked (160ms) and shrinks back (120ms). With reduced motion it appears at once.
 *
 * @returns The dot.
 */
const Dot = () => (
  <span
    aria-hidden='true'
    className={tm(
      'pointer-events-none absolute size-[37.5%] rounded-full bg-current',
      'scale-0 group-has-checked/circle:scale-100',
      'motion-safe:transition-[scale] motion-safe:duration-120 motion-safe:ease-in motion-safe:group-has-checked/circle:duration-160 motion-safe:group-has-checked/circle:ease-out'
    )}
  />
)

//#endregion
