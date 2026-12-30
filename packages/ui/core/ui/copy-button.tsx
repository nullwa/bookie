'use client'

import { type ComponentProps, type FC, type MouseEvent, type ReactNode, useContext, useEffect, useRef, useState } from 'react'
import { Button, ButtonContext, type ButtonDefaults } from './button'
import { tm } from '../utils/tw-merge'

//#region Component

/**
 * // core/ui/copy-button.tsx
 * Figma source: → Copy button;
 *
 * Copies a text to the clipboard: a link, a key, a command.
 * It is a {@link Button}, an icon on its own unless it has a `label`. For two seconds after a press its icon is a check,
 * or a cross if the browser refused, and screen readers hear which. The label never changes, so nothing around it moves.
 *
 * @param props What to copy, the label, what to do after, the look, and every attribute of `<button>`.
 * @returns The button.
 */
const CopyButton: FC<Props> = ({ value, label, 'labels': labelsProp, onCopied, state, variant, size, radius, onClick, className, 'aria-label': ariaLabel, ...rest }) => {
  const t = { ...LABELS, ...labelsProp }
  const group = useContext(ButtonContext)
  const [result, setResult] = useState<Result>('idle')
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])

  const copy = async (e: MouseEvent<HTMLButtonElement>) => {
    onClick?.(e)
    if (e.defaultPrevented) return
    // read now: React clears it once the handler has returned
    const button = e.currentTarget
    const text = typeof value === 'function' ? value() : value
    const copied = await write(text, button)
    if (!button.isConnected) return
    setResult(copied ? 'copied' : 'failed')
    announce(copied ? t.copied : t.failed, button)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setResult('idle'), SHOWN)
    if (copied) onCopied?.(text)
  }

  const look = variant ?? group.variant ?? 'ghost'
  // on a solid button the icon keeps the text's colour, which is the one that reads on its fill
  const tinted = look !== 'solid'

  return (
    <Button
      {...(label ? { label, 'aria-label': ariaLabel } : { 'aria-label': ariaLabel ?? t.copy })}
      data-slot='copy-button'
      data-result={result}
      state={state ?? group.state ?? 'neutral'}
      variant={look}
      size={size}
      radius={radius}
      // a new key for each result, so the icon pops in
      prefix={
        <span key={result} className={tm(ICON, tinted && result === 'copied' && 'text-success-alt-foreground', tinted && result === 'failed' && 'text-error-alt-foreground')}>
          {ICONS[result]}
        </span>
      }
      onClick={copy}
      className={className}
      {...rest}
    />
  )
}
CopyButton.displayName = 'CopyButton'

export { CopyButton }

//#endregion

//#region Types

/**
 * What the button shows: nothing yet, that it worked, or that it didn't.
 */
type Result = 'idle' | 'copied' | 'failed'

/**
 * The button's props, and every attribute of `<button>`.
 */
type Props = Omit<ComponentProps<'button'>, 'prefix' | 'children' | 'value'> &
  ButtonDefaults & {
    /**
     * The text to copy, or a function that reads it when the button is pressed.
     */
    value: string | (() => string)
    /**
     * Text beside the icon, such as "Copy link"; left out, the icon is on its own.
     */
    label?: string
    /**
     * Called with the text once it is on the clipboard.
     */
    onCopied?: (text: string) => void
    /**
     * The words read out by screen readers; pass the ones to change, such as a translation.
     */
    labels?: Partial<typeof LABELS>
    /**
     * The corners.
     */
    radius?: ComponentProps<typeof Button>['radius']
  }

//#endregion

//#region Constants

/**
 * The words read out by screen readers, in English.
 * Pass `labels` to translate them.
 */
const LABELS = {
  /**
   * The button's name, when it has no `label` or `aria-label`.
   */
  copy: 'Copy',
  /**
   * Said once the text is on the clipboard.
   */
  copied: 'Copied',
  /**
   * Said when the browser refused.
   */
  failed: 'Couldn’t copy',
}

/**
 * How long the check or the cross shows, in ms.
 */
const SHOWN = 2000

//#endregion

//#region Icons

/**
 * The frame the icons are drawn in.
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
 * The icon of each result: two sheets, a check and a cross.
 */
const ICONS: Record<Result, ReactNode> = {
  idle: (
    <Svg>
      <rect x='5.5' y='5.5' width='8' height='8' rx='1' />
      <path d='M10.5 5.5v-2a1 1 0 0 0-1-1h-6a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2' />
    </Svg>
  ),
  copied: (
    <Svg>
      <path d='m3.5 8.5 3 3 6-7' />
    </Svg>
  ),
  failed: (
    <Svg>
      <path d='m4.5 4.5 7 7m0-7-7 7' />
    </Svg>
  ),
}

//#endregion

//#region Styles

/**
 * The icon's box.
 * A new icon grows in from 75% over 150ms; with reduced motion it is swapped at once.
 */
const ICON = 'flex motion-safe:transition-[scale,opacity] motion-safe:duration-150 motion-safe:ease-out motion-safe:starting:scale-75 motion-safe:starting:opacity-0'

//#endregion

//#region Helpers

/**
 * Puts a text on the clipboard.
 * The clipboard API only exists on `https` and `localhost`, and can be refused; then the older way is tried.
 *
 * @param text The text.
 * @param near The button that was pressed.
 * @returns `true` when the text was copied, `false` when the browser refused.
 */
async function write(text: string, near: HTMLElement) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return writeFromField(text, near)
  }
}

/**
 * Copies a text by selecting it in a hidden field.
 *
 * @param text The text.
 * @param near The button that was pressed, which gets focus back.
 * @returns `true` when the text was copied, `false` when the browser refused.
 */
function writeFromField(text: string, near: HTMLElement) {
  const focused = document.activeElement
  const field = document.createElement('textarea')
  field.value = text
  field.readOnly = true
  field.setAttribute('aria-hidden', 'true')
  field.style.cssText = 'position:fixed;top:0;left:0;opacity:0;pointer-events:none'
  hostOf(near).append(field)
  field.select()
  let copied = false
  try {
    copied = document.execCommand('copy')
  } catch {
    // refused: `copied` stays false
  }
  field.remove()
  if (focused instanceof HTMLElement) focused.focus({ preventScroll: true })
  return copied
}

/**
 * Has screen readers say a text, without moving focus.
 * The line they read is outside the button, so it changes neither the button's name nor the layout of a group it is in.
 *
 * @param text What to say.
 * @param near The button it is about.
 */
function announce(text: string, near: HTMLElement) {
  const host = hostOf(near)
  let line = host.querySelector<HTMLElement>(':scope > [data-slot=copy-status]')
  if (!line) {
    line = document.createElement('div')
    line.dataset.slot = 'copy-status'
    line.setAttribute('role', 'status')
    line.className = 'sr-only'
    host.append(line)
  }
  // emptied first, and filled a moment later: only a change is read out, also the second time
  const status = line
  status.textContent = ''
  setTimeout(() => (status.textContent = text), 100)
}

/**
 * Finds where to add an element so it can be used: an open modal makes the rest of the page inert.
 *
 * @param el An element of the page.
 * @returns The dialog around it, or the page's body.
 */
const hostOf = (el: HTMLElement) => el.closest('dialog') ?? document.body

//#endregion
