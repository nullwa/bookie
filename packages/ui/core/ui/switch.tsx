'use client'

import { type ComponentProps, type FC } from 'react'
import { CARD, CARD_VARIANTS, type ChoiceName, ChoiceText, FOCUS, INPUT, labelledBy, ROW } from './checkbox'
import { useRadius, useSize } from '../utils/theme'
import { tm, cva, type VariantProps } from '../utils/tw-merge'
import { type FieldProps, useValidation } from '../utils/validation'

//#region Component

/**
 * // core/ui/switch.tsx
 * Figma source: → Switch;
 *
 * A switch turns a setting on or off, and the change applies at once.
 *
 * A real <input type='checkbox' role='switch'> sits invisibly over the track, so clicks, the
 * keyboard (Space), forms and screen readers all work natively; screen readers announce it
 * as on or off. The track and the knob only draw its state.
 *
 * @param props The label and its texts, the rule, the look, and every attribute of `<input>`.
 * @returns The control and its label.
 */
const Switch: FC<Props> = ({ label, description, error, validate, required, onChange, onInvalid, variant, placement, state, size, radius, id, className, ref, ...rest }) => {
  size = useSize(size)
  radius = useRadius(radius)
  const { fieldId, message, field } = useValidation<HTMLInputElement>({ ...rest, id, description, error, rule: validate && ((el) => validate(el.checked)), showOn: 'change', onChange, onInvalid, ref })

  return (
    <label htmlFor={fieldId} data-slot='switch' className={tm(root({ variant, placement, state, size, radius }), className)}>
      {/* one line tall, so the track stays centred on the first line of the label */}
      <span className='flex h-lh shrink-0 items-center'>
        {/* a card draws the focus ring around itself, so the track doesn't draw a second one */}
        <span className={tm(track({ state, size, radius }), variant !== 'card' && FOCUS)}>
          <input
            type='checkbox'
            // oxlint-disable-next-line jsx-a11y/role-has-required-aria-props -- a native checkbox reports its own checked state
            role='switch'
            required={required}
            className={INPUT}
            {...rest}
            {...field}
            aria-labelledby={labelledBy(fieldId, { ...rest, label })}
          />
          <span aria-hidden='true' className={knob({ radius })} />
        </span>
      </span>

      <ChoiceText fieldId={fieldId} label={label} description={description} error={message} required={required} />
    </label>
  )
}
Switch.displayName = 'Switch'

export { Switch }

//#endregion

//#region Types

/**
 * The switch's props, and every attribute of `<input>`.
 */
type Props = Omit<ComponentProps<'input'>, 'type' | 'role' | 'size' | 'children'> & VariantProps<typeof track> & Pick<VariantProps<typeof root>, 'variant' | 'placement'> & FieldProps<boolean> & ChoiceName

//#endregion

//#region Styles

/**
 * The row, plain or as a card.
 * `group/switch` lets the parts inside follow its hover.
 */
const root = cva(['group/switch', ROW], {
  variants: {
    variant: {
      default: 'w-fit',
      card: [
        ...CARD,
        // unchecked only: a card that is on keeps its state border
        'hover:[&:not(:has(:checked))]:border-separator-tertiary',
      ],
    },
    // where the track sits: before the label, or after it
    placement: {
      start: null,
      end: 'flex-row-reverse',
    },
    state: { default: null, brand: null, error: null, success: null, warning: null, info: null },
    size: {
      sm: 'text-sm',
      md: 'text-base',
      lg: 'text-base',
    },
    radius: { none: null, sm: null, md: null, lg: null, rounded: null },
  },
  compoundVariants: [
    ...CARD_VARIANTS,
    { variant: 'card', radius: 'rounded', class: 'rounded-xl' },
    // an invalid card shows the error border while off
    { variant: 'card', class: '[&:has([aria-invalid=true]):not(:has(:checked))]:border-error' },
  ],
  defaultVariants: { variant: 'default', placement: 'start', state: 'default', size: 'md', radius: 'sm' },
})

/**
 * The track.
 * `--travel` is how far the knob slides: the track width, minus the knob, minus 2px each side.
 * The knob colour is the track's text colour when on, set in every state so it never jumps mid-slide.
 */
const track = cva(
  [
    'group/track relative flex shrink-0 items-center p-0.5',
    'border border-transparent bg-separator-secondary shadow-[inset_0_1px_2px_rgb(0_0_0/0.08)]',
    // 150ms in on hover, 120ms out
    'transition-[background-color,border-color,box-shadow] duration-120 group-hover/switch:duration-150',
    // off only: an on track keeps its fill
    'group-hover/switch:[&:not(:has(:checked))]:bg-separator-tertiary',
    // an invalid field shows the error border while off
    '[&:has([aria-invalid=true]):not(:has(:checked))]:border-error',
    // on: filled like a solid button
    'has-checked:shadow-skeuomorphic',
  ],
  {
    variants: {
      state: { default: null, brand: null, error: null, success: null, warning: null, info: null },
      size: {
        sm: 'h-3.5 w-6 [--travel:--spacing(2.5)]',
        md: 'h-4 w-7 [--travel:--spacing(3)]',
        lg: 'h-5 w-9 [--travel:--spacing(4)]',
      },
      radius: {
        none: 'rounded-none',
        sm: 'rounded-xs',
        md: 'rounded-sm',
        lg: 'rounded-md',
        rounded: 'rounded-full',
      },
    },
    compoundVariants: [
      // ─── state: default (dark in light mode, light in dark mode) ──────────────
      {
        state: 'default',
        class: 'has-checked:bg-eclipse has-checked:border-eclipse text-snow dark:has-checked:bg-snow dark:has-checked:border-snow dark:text-eclipse group-hover/switch:has-checked:bg-eclipse/90 dark:group-hover/switch:has-checked:bg-snow/90',
      },
      // ─── state: brand ─────────────────────────────────────────────────────────
      { state: 'brand', class: 'has-checked:bg-brand has-checked:border-brand text-brand-foreground group-hover/switch:has-checked:bg-brand-hover' },
      // ─── state: error ─────────────────────────────────────────────────────────
      { state: 'error', class: 'has-checked:bg-error has-checked:border-error text-error-foreground group-hover/switch:has-checked:bg-error-hover' },
      // ─── state: success ───────────────────────────────────────────────────────
      { state: 'success', class: 'has-checked:bg-success has-checked:border-success text-success-foreground group-hover/switch:has-checked:bg-success-hover' },
      // ─── state: warning ───────────────────────────────────────────────────────
      { state: 'warning', class: 'has-checked:bg-warning has-checked:border-warning text-warning-foreground group-hover/switch:has-checked:bg-warning-hover' },
      // ─── state: info ──────────────────────────────────────────────────────────
      { state: 'info', class: 'has-checked:bg-info has-checked:border-info text-info-foreground group-hover/switch:has-checked:bg-info-hover' },
    ],
    defaultVariants: {
      state: 'default',
      size: 'md',
      radius: 'sm',
    },
  }
)

/**
 * The knob slides by `--travel` (180ms). While pressed it stretches toward the side it will move to,
 * by transform only: from the left edge when off, from the right edge when on, and the other way round in right-to-left text.
 * With reduced motion it jumps, and does not stretch.
 */
const knob = cva(
  [
    'pointer-events-none aspect-square h-full bg-white shadow-[0_1px_2px_rgb(0_0_0/0.2)]',
    'origin-left group-has-checked/track:origin-right group-has-checked/track:translate-x-(--travel) group-has-checked/track:bg-current',
    'rtl:origin-right rtl:group-has-checked/track:origin-left rtl:group-has-checked/track:-translate-x-(--travel)',
    'motion-safe:transition-[translate,scale,background-color] motion-safe:duration-180 motion-safe:ease-[cubic-bezier(0.3,0.7,0.4,1)]',
    'motion-safe:group-active/switch:scale-x-125 motion-safe:group-active/switch:duration-90',
    'group-has-disabled/track:scale-x-100',
  ],
  {
    variants: {
      radius: {
        none: 'rounded-none',
        sm: 'rounded-[1px]',
        md: 'rounded-xs',
        lg: 'rounded-sm',
        rounded: 'rounded-full',
      },
    },
    defaultVariants: { radius: 'sm' },
  }
)

//#endregion
