'use client'

import { type ComponentProps, type FC, type ReactNode } from 'react'
import { Tooltip } from './tooltip'
import { useSize } from '../utils/theme'
import { tm, cva, type VariantProps } from '../utils/tw-merge'

//#region Component

/**
 * // core/ui/label.tsx
 * Figma source: → Label;
 *
 * The name of a field.
 * Input, Code input, Textarea, Select, Date picker, File upload, Slider and RadioGroup use it for their `label`. Use it yourself for a
 * field of your own, or a group of them. It is a real `<label>`, so clicking it focuses the field `htmlFor` points at;
 * `as='legend'` names a `<fieldset>` instead.
 *
 * - `required` adds a red asterisk and `optional` a muted "(optional)": mark one or the other in a form, not both. The
 *   asterisk is hidden from screen readers, which hear the field's own `required`.
 * - `hint` puts an info icon a small gap after the name, with the text in a tooltip on hover and keyboard focus.
 * - `suffix` sits at the end of the row, for a link such as "Forgot password?". Both stay outside a `<label>`.
 *
 * @param props The name, its marks and extras, and every attribute of `<label>`.
 * @returns The label, inside a row when it has a `hint` or a `suffix`.
 */
const Label: FC<Props> = ({ as = 'label', required = false, optional = false, hint, hintLabel, suffix, size, disabled = false, className, children, ...rest }) => {
  size = useSize(size)
  // one type for the three tags: they take the same props here
  const Tag = as as 'label'
  const isLabel = as === 'label'

  const name = (
    <>
      {children}
      {required && (
        <span aria-hidden='true' className='ms-0.5 text-error-alt-foreground'>
          *
        </span>
      )}
      {optional && !required && <span className='ms-1 font-normal text-foreground-muted'>{typeof optional === 'string' ? optional : '(optional)'}</span>}
    </>
  )

  // a small button with the tooltip: focusable, so keyboard and screen reader users get the hint too
  const tip = hint && (
    <Tooltip content={hint} side='top'>
      <button type='button' aria-label={hintLabel ?? (typeof children === 'string' ? `About ${children}` : 'More information')} disabled={disabled} className={tm(HINT, size === 'sm' ? '[&_svg]:size-3' : '[&_svg]:size-3.5')}>
        <InfoIcon />
      </button>
    </Tooltip>
  )
  const end = suffix && <span className={tm('ms-auto shrink-0 font-normal', size === 'sm' ? 'text-xs' : 'text-sm')}>{suffix}</span>

  // a legend or a span holds the hint and the suffix itself: a legend has to stay the fieldset's first child
  if (!isLabel)
    return (
      <Tag data-slot='label' data-disabled={disabled || undefined} className={tm(styles({ size }), (tip || end) && 'flex items-center gap-1.5', end && 'w-full', className)} {...rest}>
        <span>{name}</span>
        {tip}
        {end}
      </Tag>
    )

  const text = (
    <Tag data-slot='label' data-disabled={disabled || undefined} className={tm(styles({ size }), !tip && !end && className)} {...rest}>
      {name}
    </Tag>
  )
  if (!tip && !end) return text

  // the row: the label, the hint a small gap after it, and the suffix at the end; the hint and the suffix sit outside
  // the <label>, so clicking them doesn't focus the field, and a link in them stays its own control
  return (
    <div data-slot='label-row' className={tm('flex items-center gap-1.5', end ? 'w-full' : 'w-fit', className)}>
      {text}
      {tip}
      {end}
    </div>
  )
}
Label.displayName = 'Label'

export { Label }

//#endregion

//#region Types

/**
 * The label's props, and every attribute of `<label>`.
 */
type Props = Omit<ComponentProps<'label'>, 'prefix'> &
  VariantProps<typeof styles> & {
    /**
     * A <label> for one field (the default), a <legend> to name a fieldset, or a <span> for a name read through aria-labelledby.
     */
    as?: 'label' | 'legend' | 'span'
    /**
     * Adds a red asterisk; put `required` on the field too, so screen readers hear it.
     */
    required?: boolean
    /**
     * Adds a muted "(optional)", or the text you give, such as "(if any)".
     */
    optional?: boolean | string
    /**
     * A short explanation, in a tooltip on an info icon after the name: "We only use it to send your receipt".
     */
    hint?: ReactNode
    /**
     * The info icon's name for screen readers; "About Email address" by default.
     */
    hintLabel?: string
    /**
     * At the end of the row, outside the label: a link such as "Forgot password?".
     */
    suffix?: ReactNode
    /**
     * Dims the label, to match a disabled field.
     */
    disabled?: boolean
    /**
     * The name's text.
     */
    children?: ReactNode
  }

//#endregion

//#region Styles

/**
 * The hint's button.
 * A muted icon that darkens on hover, with the library's focus ring.
 */
const HINT = [
  'inline-flex shrink-0 cursor-help items-center justify-center rounded-full text-foreground-muted transition-colors duration-120',
  'hover:text-foreground-primary focus-visible:text-foreground-primary disabled:cursor-not-allowed disabled:opacity-60',
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid focus-visible:outline-current',
].join(' ')

/**
 * The name itself.
 * As wide as its text, so clicking the empty space beside it doesn't focus the field.
 */
const styles = cva('w-fit font-medium text-foreground-primary first-letter:uppercase data-disabled:opacity-60 [legend&]:mb-1.5', {
  variants: {
    size: {
      sm: 'text-sm',
      md: 'text-base',
      lg: 'text-base',
    },
  },
  defaultVariants: { size: 'md' },
})

//#endregion

//#region Helpers

/**
 * The "i" in a circle, on the hint's button.
 *
 * @returns The icon.
 */
const InfoIcon = () => (
  <svg viewBox='0 0 16 16' fill='none' stroke='currentColor' strokeWidth='1.5' strokeLinecap='round' aria-hidden='true'>
    <circle cx='8' cy='8' r='6.25' />
    <path d='M8 7.25v3.5' />
    <circle cx='8' cy='5' r='0.75' fill='currentColor' stroke='none' />
  </svg>
)

//#endregion
