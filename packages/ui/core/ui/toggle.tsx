'use client'

import { type ComponentProps, type FC, type KeyboardEvent, type MouseEvent, type ReactNode, createContext, useContext, useState } from 'react'
import { Button, type ButtonDefaults } from './button'
import { ButtonGroup } from './button-group'
import { tm } from '../utils/tw-merge'

/**
 * What the development warnings read. Bundlers fill it in, and projects without Node's types don't know it.
 */
declare const process: { env: { NODE_ENV?: string } }

//#region Components

/**
 * // core/ui/toggle.tsx
 * Figma source: → Toggle;
 *
 * A button that stays pressed until it is pressed again, such as Bold in a toolbar or Mute in a call.
 * It is a {@link Button}: quiet while off, solid in its `state` colour while on. `aria-pressed` tells screen readers
 * which, so keep the label the same in both.
 *
 * It keeps its own state, or takes `pressed` from outside. In a {@link ToggleGroup} the group decides, by its `value`.
 *
 * @param props The label or icon, whether it is on, the look, and every attribute of `<button>`.
 * @returns The button.
 */
const Toggle: FC<ToggleProps> = ({ value, pressed, defaultPressed = false, onPressedChange, label, prefix, suffix, state, variant, size, radius, disabled, onClick, className, 'aria-label': ariaLabel, ...rest }) => {
  const group = useContext(ToggleContext)
  const [own, setOwn] = useState(defaultPressed)
  const inGroup = group && value !== undefined
  const on = inGroup ? group.picked.includes(value) : (pressed ?? own)

  if (process.env.NODE_ENV !== 'production' && group && value === undefined) console.warn('[Toggle]: give each Toggle inside a ToggleGroup a `value`.')

  const press = (e: MouseEvent<HTMLButtonElement>) => {
    onClick?.(e)
    if (e.defaultPrevented) return
    if (inGroup) return group.press(value)
    if (pressed === undefined) setOwn(!on)
    onPressedChange?.(!on)
  }

  // an icon alone needs a name; the types ask for it
  const name = label ? { label, 'aria-label': ariaLabel } : { 'aria-label': ariaLabel ?? '' }

  return (
    <Button
      {...name}
      data-slot='toggle'
      aria-pressed={on}
      prefix={prefix}
      suffix={suffix}
      state={on ? (state ?? group?.state ?? 'default') : 'neutral'}
      variant={on ? 'solid' : (variant ?? group?.variant ?? 'outline')}
      size={size}
      radius={radius}
      disabled={disabled || group?.disabled}
      onClick={press}
      className={tm(group && (group.vertical ? DIVIDER.vertical : DIVIDER.horizontal), className)}
      {...rest}
    />
  )
}
Toggle.displayName = 'Toggle'

/**
 * A row of {@link Toggle}s that belong together: pick one, or several with `multiple`.
 * It is a {@link ButtonGroup}, so the buttons join into one control. With one choice, pressing the chosen button again
 * keeps it on; `clearable` lets that turn it off.
 *
 * Every button is reached with Tab; the arrow keys, Home and End move between them too.
 *
 * @param props The value, how many can be on, the look its toggles share, and every attribute of `<div>`.
 * @returns The group, with its toggles.
 */
const ToggleGroup: FC<ToggleGroupProps> = ({ value, defaultValue, onValueChange, multiple, clearable = false, state, variant, size, orientation = 'horizontal', disabled, onKeyDown, children, ...rest }) => {
  const [own, setOwn] = useState(() => toList(defaultValue))
  const picked = value === undefined ? own : toList(value)
  const vertical = orientation === 'vertical'

  const press = (pressed: string) => {
    const on = picked.includes(pressed)
    if (on && !multiple && !clearable) return
    const rest = multiple ? picked.filter((v) => v !== pressed) : []
    const next = on ? rest : [...rest, pressed]
    if (value === undefined)
      setOwn(next)
      // the props' types pair `multiple` with the kind of value; inside, both are lists
    ;(onValueChange as ((value: string | string[] | null) => void) | undefined)?.(multiple ? next : (next[0] ?? null))
  }

  const move = (e: KeyboardEvent<HTMLDivElement>) => {
    onKeyDown?.(e)
    if (e.defaultPrevented) return
    const toggles = [...e.currentTarget.querySelectorAll<HTMLElement>('[data-slot=toggle]:not(:disabled)')]
    const at = toggles.indexOf(e.target as HTMLElement)
    if (at < 0) return
    const rtl = !vertical && getComputedStyle(e.currentTarget).direction === 'rtl'
    const [back, forward] =
      vertical ? ['ArrowUp', 'ArrowDown']
      : rtl ? ['ArrowRight', 'ArrowLeft']
      : ['ArrowLeft', 'ArrowRight']
    const to = { [back]: at - 1, [forward]: at + 1, Home: 0, End: -1 }[e.key]
    if (to === undefined) return
    e.preventDefault()
    toggles.at(to % toggles.length)?.focus()
  }

  return (
    <ToggleContext.Provider value={{ picked, press, state, variant, disabled, vertical }}>
      <ButtonGroup data-slot='toggle-group' orientation={orientation} size={size} onKeyDown={move} {...rest}>
        {children}
      </ButtonGroup>
    </ToggleContext.Provider>
  )
}
ToggleGroup.displayName = 'ToggleGroup'

export { Toggle, ToggleGroup }

//#endregion

//#region Types

/**
 * The look a toggle can have, and a group can share.
 */
type Look = {
  /**
   * The colour while it is on; `default` is black, or white in dark mode.
   * Button's `neutral` is left out: on would look like off.
   */
  state?: 'default' | 'brand' | 'info' | 'success' | 'warning' | 'error'
  /**
   * How it looks while it is off: with a border (`outline`), or without (`ghost`).
   */
  variant?: 'outline' | 'ghost'
  /**
   * The height: 28, 32 or 36px.
   */
  size?: ButtonDefaults['size']
}

/**
 * The toggle's props, and every attribute of `<button>`.
 * Without a `label` it needs an `aria-label`.
 */
export type ToggleProps = Omit<ComponentProps<'button'>, 'prefix' | 'children' | 'value' | 'aria-label' | 'aria-pressed'> &
  Look & {
    /**
     * Names it in a {@link ToggleGroup}, where it is needed.
     */
    value?: string
    /**
     * Whether it is on, when you control it.
     */
    pressed?: boolean
    /**
     * Whether it is on at first.
     */
    defaultPressed?: boolean
    /**
     * Called with `true` when it turns on and `false` when it turns off.
     * In a group, use the group's `onValueChange`.
     */
    onPressedChange?: (pressed: boolean) => void
    /**
     * An icon before the label, or on its own.
     */
    prefix?: ReactNode
    /**
     * An icon after the label.
     */
    suffix?: ReactNode
    /**
     * The corners.
     * In a group, set `radius` on the group.
     */
    radius?: ComponentProps<typeof Button>['radius']
  } & (
    | {
        /**
         * The text, the same whether it is on or off.
         */
        'label': string
        /**
         * The name for screen readers, when it should differ from the label.
         */
        'aria-label'?: string
      }
    | {
        /**
         * Left out for an icon on its own.
         */
        'label'?: undefined
        /**
         * The name for screen readers, needed without a `label`.
         */
        'aria-label': string
      }
  )

/**
 * The group's props, and every attribute of `<div>`.
 */
export type ToggleGroupProps = Omit<ComponentProps<typeof ButtonGroup>, 'defaultValue' | 'state' | 'variant' | 'size'> &
  Look & {
    /**
     * `true` turns every toggle off for clicks and keys; `false` leaves each to its own `disabled`.
     */
    disabled?: boolean
  } & (
    | {
        /**
         * One toggle on at a time.
         */
        multiple?: false
        /**
         * The toggle that is on, when you control it; `null` for none.
         */
        value?: string | null
        /**
         * The toggle that is on at first.
         */
        defaultValue?: string | null
        /**
         * Called with the toggle that turned on, or `null` when it was cleared.
         */
        onValueChange?: (value: string | null) => void
        /**
         * `true` lets a press on the chosen toggle turn it off; `false` (the default) keeps it on.
         */
        clearable?: boolean
      }
    | {
        /**
         * Any number of toggles on.
         */
        multiple: true
        /**
         * The toggles that are on, when you control them.
         */
        value?: string[]
        /**
         * The toggles that are on at first.
         */
        defaultValue?: string[]
        /**
         * Called with every toggle that is on, in the order they were pressed.
         */
        onValueChange?: (value: string[]) => void
        /**
         * Not used here: any toggle can be turned off.
         */
        clearable?: undefined
      }
  )

/**
 * What a group tells its toggles.
 */
type Group = Pick<Look, 'state' | 'variant'> & {
  /**
   * The values that are on.
   */
  picked: string[]
  /**
   * Turns a toggle on or off, by the group's rules.
   */
  press: (value: string) => void
  /**
   * `true` when the whole group is disabled, `false` or left out when it isn't.
   */
  disabled?: boolean
  /**
   * `true` in a column, `false` in a row.
   */
  vertical: boolean
}

//#endregion

//#region Context

/**
 * The group around a toggle; `null` for a toggle on its own.
 */
const ToggleContext = createContext<Group | null>(null)

//#endregion

//#region Styles

/**
 * The line between two toggles that are both on.
 * They share one fill, so the border they share takes the page's surface colour. A toggle that is on also sits above its
 * neighbours, so its whole border shows.
 */
const DIVIDER = {
  horizontal: 'aria-pressed:z-1 [[aria-pressed=true]+&]:aria-pressed:border-s-surface',
  vertical: 'aria-pressed:z-1 [[aria-pressed=true]+&]:aria-pressed:border-t-surface',
}

//#endregion

//#region Helpers

/**
 * Turns a group's value into a list.
 *
 * @param value One value, several, or none.
 * @returns The values that are on.
 */
const toList = (value: string | string[] | null | undefined) =>
  Array.isArray(value) ? value
  : value ? [value]
  : []

//#endregion
