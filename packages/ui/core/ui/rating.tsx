'use client'

import { type ComponentProps, type FC, type ReactNode, useEffect, useId, useRef, useState } from 'react'
import { INPUT } from './checkbox'
import { type FieldTexts } from './field-message'
import { RadioGroup } from './radio'
import { useLocale, useSize } from '../utils/theme'
import { tm, cva, type VariantProps } from '../utils/tw-merge'

//#region Component

/**
 * // core/ui/rating.tsx
 * Figma source: → Rating;
 *
 * A score out of a few stars, to pick or to show.
 * - By default it is a field: a `RadioGroup` with one real radio per step laid over the stars, so clicks, arrow keys,
 *   forms and screen readers work natively. `step={0.5}` adds the halves.
 * - With `readOnly` it is one image that shows any score, such as an average of `4.3`.
 *
 * A value of `0` means not rated.
 *
 * @param props The value, the number of stars, the texts, the look, and every attribute of `<div>`.
 * @returns The stars, with the label and messages of a field if it has any.
 */
const Rating: FC<Props> = (props) => (props.readOnly ? <Score {...props} /> : <Picker {...props} />)
Rating.displayName = 'Rating'

export { Rating }

//#endregion

//#region Types

/**
 * The props of both kinds, and every attribute of `<div>`.
 */
type Base = Omit<ComponentProps<'div'>, 'defaultValue' | 'onChange' | 'children'> &
  VariantProps<typeof star> &
  VariantProps<typeof fill> & {
    /**
     * How many stars there are; `5` by default.
     */
    max?: number
    /**
     * Drawn in place of the star, in outline: it is filled with the state colour as far as the score goes.
     */
    icon?: ReactNode
    /**
     * Shows the score as a number after the stars.
     */
    showValue?: boolean
    /**
     * The locale the number is written in; fixed, so the server and the browser agree.
     * The theme's by default, which is `en-US` without one.
     */
    locale?: string
    /**
     * The words read out by screen readers; pass the ones to change, such as a translation.
     */
    labels?: Partial<typeof LABELS>
  }

/**
 * A rating to look at.
 */
type ScoreProps = Base & {
  /**
   * Shows the score without letting people change it.
   */
  readOnly: true
  /**
   * The score, with any fraction.
   */
  value: number
}

/**
 * A rating to pick.
 * Without a `label` it needs an `aria-label`.
 */
type PickerProps = Base &
  FieldTexts & {
    /**
     * Left out for a field.
     */
    readOnly?: false
    /**
     * The picked score, controlled; `0` for none.
     */
    value?: number
    /**
     * The score picked at first, uncontrolled; `0` by default.
     */
    defaultValue?: number
    /**
     * Called with the score the user picks, or `0` when they clear it.
     */
    onValueChange?: (value: number) => void
    /**
     * Whole stars, or halves too; `1` by default.
     */
    step?: 1 | 0.5
    /**
     * Pressing the picked star again clears the score.
     */
    clearable?: boolean
    /**
     * Sends the score with a form; nothing is sent while there is none.
     */
    name?: string
    /**
     * A score must be picked before the form submits.
     */
    required?: boolean
    /**
     * Your own rule, given the score, `0` while there is none.
     * Return a message to block the form, or nothing to accept it.
     */
    validate?: (value: number) => string | undefined | null
    /**
     * Dims the stars and stops them from being picked.
     */
    disabled?: boolean
  } & ({ label: string } | { 'label'?: undefined; 'aria-label': string })

/**
 * The rating's props, by `readOnly`.
 */
type Props = ScoreProps | PickerProps

//#endregion

//#region Constants

/**
 * The words read out by screen readers.
 */
const LABELS = {
  /**
   * The name of one step of a field.
   */
  star: (value: number) => (value === 1 ? '1 star' : `${value} stars`),
  /**
   * The name of a read-only rating.
   */
  score: (value: number, max: number) => `${value} out of ${max} stars`,
}

//#endregion

//#region Styles

/**
 * The row of stars.
 * It is pulled back by the padding of the first star, so the star lines up with the label above.
 */
const ROW = '-ms-0.5 flex w-fit flex-nowrap items-center gap-0'

/**
 * One star.
 * The padding belongs to it, so there is no dead space between two stars.
 */
const star = cva('relative box-content shrink-0 rounded-sm p-0.5 text-foreground-muted/70 [&_svg]:block [&_svg]:size-full', {
  variants: {
    size: { sm: 'size-4', md: 'size-5', lg: 'size-6' },
  },
  defaultVariants: { size: 'md' },
})

/**
 * The filled copy over a star, cut at the score.
 */
const fill = cva('block h-full overflow-hidden [&_svg]:fill-current', {
  variants: {
    state: {
      default: 'text-eclipse dark:text-snow',
      brand: 'text-brand',
      error: 'text-error',
      success: 'text-success',
      warning: 'text-warning',
      info: 'text-info',
    },
  },
  defaultVariants: { state: 'default' },
})

/**
 * What a star of a field adds: the focus ring, and a small dip while it is pressed.
 */
const PRESSABLE = ['has-focus-visible:outline-2 has-focus-visible:outline-solid has-focus-visible:outline-foreground-primary', 'motion-safe:transition-[scale] motion-safe:duration-120 motion-safe:has-enabled:has-active:scale-90'].join(' ')

//#endregion

//#region Helpers

/**
 * The read-only rating: one image, named by its score.
 *
 * @param props The score, the look, and every attribute of `<div>`.
 * @returns The stars.
 */
const Score = ({ readOnly: _, value, max = 5, icon, showValue, locale, labels, state, size, className, ...rest }: ScoreProps) => {
  size = useSize(size)
  const score = clamp(value, max)
  return (
    <div role='img' aria-label={{ ...LABELS, ...labels }.score(round(score), max)} data-slot='rating' className={tm(ROW, className)} {...rest}>
      {starsOf(max).map((n) => (
        <Star key={n} filled={score - n + 1} icon={icon} state={state} size={size} />
      ))}
      {showValue && <Value value={score} locale={locale} size={size} />}
    </div>
  )
}

/**
 * The rating as a field: a `RadioGroup` whose radios lie over the stars.
 *
 * @param props The value, the rule, the texts, the look, and every attribute of `<div>`.
 * @returns The stars, with the label and messages if it has any.
 */
const Picker = ({ readOnly: _, value, defaultValue = 0, onValueChange, max = 5, step = 1, clearable, icon, showValue, locale, labels, name, required, validate, disabled, state, size, className, ...rest }: PickerProps) => {
  size = useSize(size)
  const autoName = useId()
  const t = { ...LABELS, ...labels }

  const controlled = value !== undefined
  const [own, setOwn] = useState(defaultValue)
  const current = clamp(controlled ? value : own, max)
  // the score under the mouse, shown until it leaves or picks
  const [hovered, setHovered] = useState<number | null>(null)
  const shown = disabled ? current : (hovered ?? current)

  const pick = (next: number) => {
    setHovered(null)
    if (!controlled) setOwn(next)
    onValueChange?.(next)
  }

  // a form reset puts the radios back to their first state: follow it, or keep a controlled value
  const first = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const form = first.current?.form
    if (!form) return
    const reset = () =>
      // the reset event fires before the radios change back
      setTimeout(() => {
        if (!controlled) return setOwn(defaultValue)
        const radios = first.current?.closest('[data-slot=rating]')?.querySelectorAll<HTMLInputElement>('input[type=radio]')
        for (const radio of radios ?? []) radio.checked = Number(radio.value) === current
      })
    form.addEventListener('reset', reset)
    return () => form.removeEventListener('reset', reset)
  }, [controlled, current, defaultValue])

  return (
    <RadioGroup
      data-slot='rating'
      name={name ?? autoName}
      orientation='horizontal'
      required={required}
      disabled={disabled}
      validate={validate && ((picked) => validate(Number(picked ?? 0)))}
      size={size}
      onPointerLeave={() => setHovered(null)}
      className={tm(ROW, disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer', className)}
      {...rest}>
      {starsOf(max).map((n) => (
        <Star key={n} filled={shown - n + 1} icon={icon} state={state} size={size} className={PRESSABLE}>
          {(step === 0.5 ? [n - 0.5, n] : [n]).map((score, i) => (
            <input
              key={score}
              ref={n === 1 && i === 0 ? first : undefined}
              type='radio'
              name={name ?? autoName}
              value={score}
              checked={current === score}
              required={required}
              disabled={disabled}
              aria-label={t.star(score)}
              onChange={() => pick(score)}
              // a click on the picked one changes nothing by itself, so it is free to mean "clear"
              onClick={() => clearable && current === score && pick(0)}
              // browsers send no click for Space on a picked radio; on key up, as by then it would be picked again
              onKeyUp={(e) => {
                if (!clearable || e.key !== ' ' || current !== score) return
                e.preventDefault()
                pick(0)
              }}
              // a finger doesn't hover: it would leave the preview behind
              onPointerEnter={(e) => e.pointerType === 'mouse' && setHovered(score)}
              className={tm(INPUT, step === 0.5 && 'w-1/2', i === 1 && 'inset-s-1/2')}
            />
          ))}
        </Star>
      ))}
      {showValue && shown > 0 && <Value value={shown} locale={locale} size={size} />}
    </RadioGroup>
  )
}

/**
 * One star: its outline, and a filled copy cut at the score.
 *
 * @param props How much of it is filled, the icon, the look, and the radios over it.
 * @returns The star.
 */
const Star = ({ filled, icon = <StarIcon />, state, size, className, children }: StarProps) => {
  const part = clamp(filled, 1)
  return (
    <span data-slot='rating-star' data-filled={part} className={tm(star({ size }), className)}>
      <span aria-hidden='true' className='pointer-events-none block size-full'>
        {icon}
      </span>
      {part > 0 && (
        <span aria-hidden='true' className='pointer-events-none absolute inset-0.5'>
          <span className={fill({ state })} style={{ width: `${part * 100}%` }}>
            {/* as wide as the star whatever the cut, so the icon isn't squeezed */}
            <span className='block h-full' style={{ width: `${100 / part}%` }}>
              {icon}
            </span>
          </span>
        </span>
      )}
      {children}
    </span>
  )
}

/**
 * What {@link Star} takes.
 */
type StarProps = Pick<Base, 'icon' | 'state' | 'size' | 'className'> & {
  /**
   * How much of it is filled, from `0` to `1`; anything past either end counts as that end.
   */
  filled: number
  /**
   * The radios of a field.
   */
  children?: ReactNode
}

/**
 * The score as a number, after the stars.
 * Hidden from screen readers, which hear it from the stars.
 *
 * @param props The score, the locale and the size.
 * @returns The number, with one decimal at most.
 */
const Value = ({ value, locale: localeProp, size }: Pick<Base, 'locale' | 'size'> & { value: number }) => {
  const locale = useLocale(localeProp)

  return (
    <span aria-hidden='true' data-slot='rating-value' className={tm('ms-1.5 font-medium text-foreground-primary tabular-nums', size === 'sm' ? 'text-sm' : 'text-base')}>
      {round(value).toLocaleString(locale)}
    </span>
  )
}

/**
 * The star.
 *
 * @returns The icon, in outline.
 */
const StarIcon = () => (
  <svg viewBox='0 0 16 16' fill='none' stroke='currentColor' strokeWidth='1.25' strokeLinejoin='round'>
    <path d='m8 1.5 2.01 4.07 4.49.65-3.25 3.17.77 4.47L8 11.75l-4.02 2.11.77-4.47L1.5 6.22l4.49-.65Z' />
  </svg>
)

/**
 * Numbers the stars.
 *
 * @param max How many there are.
 * @returns `1` to `max`.
 */
const starsOf = (max: number) => Array.from({ length: max }, (_, i) => i + 1)

/**
 * Keeps a score between `0` and a limit.
 *
 * @param value The score.
 * @param max The limit.
 * @returns The score, or the limit it passed; `0` for `NaN`.
 */
const clamp = (value: number, max: number) => Math.min(max, Math.max(0, value || 0))

/**
 * Rounds a score to one decimal.
 *
 * @param value The score.
 * @returns The rounded score.
 */
const round = (value: number) => Math.round(value * 10) / 10

//#endregion
