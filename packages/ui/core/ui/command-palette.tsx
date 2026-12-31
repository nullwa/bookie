'use client'

import { type ComponentProps, type FC, type KeyboardEvent, type MouseEvent, type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { Kbd } from './kbd'
import { type DialogProps, useDialog } from '../utils/dialog'
import { useRadius, useSize } from '../utils/theme'
import { tm, cva, type VariantProps } from '../utils/tw-merge'

//#region Component

/**
 * // core/ui/command-palette.tsx
 * Figma source: → Command Palette;
 *
 * A search box over the page that finds and runs commands: go to a page, create something,
 * change a setting. It opens with ⌘K (Ctrl+K on Windows and Linux) from anywhere on the page, or
 * from its trigger. Items are plain data: a label, an icon, a shortcut, a group, words it is
 * also found by, and a link or a function to run.
 *
 * Built on the native modal `<dialog>`, as Modal is: focus stays inside and goes back where it
 * was on close. The search box is an ARIA combobox: arrow keys move through the results while
 * typing continues, Enter runs the highlighted one, and Escape clears the search, then closes.
 *
 * @param props The items, what runs them, how it opens, and the look.
 * @returns The trigger and the palette.
 */
const CommandPalette: FC<Props> = ({ items, onAction, trigger, open: openProp, defaultOpen, onOpenChange, shortcut = 'mod+k', hints = true, labels: labelsProp, size, radius, className, triggerClassName, ...rest }) => {
  size = useSize(size)
  radius = useRadius(radius, 'lg')
  const t = { ...LABELS, ...labelsProp }
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState<string | null>(null)
  // set while the list scrolls a highlighted item into view, so the pointer resting on the list doesn't take the highlight back
  const keyboardMove = useRef(false)

  const { id, open, setOpen, triggerProps, dialogProps } = useDialog({
    trigger,
    open: openProp,
    defaultOpen,
    onOpenChange,
    keyShortcuts: shortcut ? shortcut.replace(/mod/i, 'Control') : undefined,
    // each opening starts with an empty search
    opened: () => {
      setQuery('')
      setActive(null)
      input.current?.focus()
    },
  })
  const listId = `${id}-list`
  const optionId = (value: string) => `${id}-option-${value}`

  const openRef = useRef(open)
  openRef.current = open
  const setOpenRef = useRef(setOpen)
  setOpenRef.current = setOpen

  // the matches, best first, kept in their groups
  const results = useMemo(() => search(items, query), [items, query])
  const flat = useMemo(() => results.flatMap((g) => g.items).filter((i) => !i.disabled), [results])
  const current = flat.find((i) => i.value === active) ?? flat[0]

  // the shortcut toggles it from anywhere on the page
  useEffect(() => {
    if (!shortcut) return
    const keys = shortcut.toLowerCase().split('+')
    const key = keys.at(-1)
    const onKey = (e: globalThis.KeyboardEvent) => {
      // a key another handler already took, such as a site search on the same shortcut, is left to it
      if (e.key.toLowerCase() !== key || e.repeat || e.defaultPrevented) return
      const mod = keys.includes('mod') ? e.metaKey || e.ctrlKey : true
      const match = mod && keys.includes('shift') === e.shiftKey && keys.includes('alt') === e.altKey && (keys.includes('mod') || (keys.includes('ctrl') === e.ctrlKey && keys.includes('meta') === e.metaKey))
      if (!match) return
      e.preventDefault()
      setOpenRef.current(!openRef.current)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [shortcut])

  // the highlighted result stays in view
  useEffect(() => {
    if (!current || !open) return
    document.getElementById(`${id}-option-${current.value}`)?.scrollIntoView({ block: 'nearest' })
  }, [id, current, open])

  const run = (item: CommandPaletteItem, el?: HTMLElement | null) => {
    if (item.disabled) return
    // a link runs through its own click, which the browser follows (or the app's router, through onSelect)
    if (item.href && el instanceof HTMLAnchorElement) return el.click()
    item.onSelect?.()
    onAction?.(item.value)
    setOpen(false)
  }

  const move = (to: number) => {
    if (!flat.length) return
    keyboardMove.current = true
    setActive(flat[(to + flat.length) % flat.length].value)
  }

  const onInputKey = (e: KeyboardEvent<HTMLInputElement>) => {
    const index = current ? flat.indexOf(current) : -1
    switch (e.key) {
      case 'ArrowDown':
        move(index + 1)
        break
      case 'ArrowUp':
        move(index - 1)
        break
      case 'PageDown':
        move(Math.min(index + 10, flat.length - 1))
        break
      case 'PageUp':
        move(Math.max(index - 10, 0))
        break
      case 'Enter':
        if (!current || e.nativeEvent.isComposing) return
        run(current, document.getElementById(optionId(current.value)))
        break
      case 'Escape':
        // the first Escape clears the search; the dialog's own `cancel` closes it on the next
        if (!query) return
        setQuery('')
        setActive(null)
        break
      default:
        return
    }
    e.preventDefault()
  }

  const count = flat.length

  return (
    <>
      {trigger && (
        <span {...triggerProps} data-slot='command-palette-trigger' className={tm('inline-flex w-fit', triggerClassName)}>
          {trigger}
        </span>
      )}
      <dialog {...dialogProps} data-slot='command-palette' aria-label={t.title} className={tm(styles({ size, radius }), className)} {...rest}>
        <div className='flex max-h-[inherit] flex-col'>
          <div className={tm('flex shrink-0 items-center gap-2 border-b border-border', INPUT[size ?? 'md'])}>
            <SearchIcon />
            <input
              ref={input}
              role='combobox'
              aria-expanded='true'
              aria-controls={listId}
              aria-autocomplete='list'
              aria-activedescendant={current ? optionId(current.value) : undefined}
              autoComplete='off'
              autoCorrect='off'
              spellCheck={false}
              placeholder={t.placeholder}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                setActive(null)
              }}
              onKeyDown={onInputKey}
              className='h-full min-w-0 flex-1 bg-transparent text-foreground-primary outline-none placeholder:text-foreground-muted'
            />
          </div>
          <div ref={list} id={listId} role='listbox' aria-label={t.results(count)} onPointerMove={() => (keyboardMove.current = false)} className='min-h-0 flex-1 overflow-y-auto overscroll-contain scrollbar-thin p-1 empty:hidden'>
            {results.map((group, g) => {
              const head = group.name ? `${id}-group-${g}` : undefined
              return (
                <div key={group.name ?? `group-${g}`} role='group' aria-labelledby={head} className='flex flex-col'>
                  {group.name && (
                    <div id={head} role='presentation' className={tm('px-2 pt-2 pb-1 font-medium text-foreground-muted', size === 'sm' ? 'text-xs' : 'text-sm')}>
                      {group.name}
                    </div>
                  )}
                  {group.items.map((item) => {
                    const selected = current?.value === item.value
                    const content = (
                      <>
                        {item.prefix && <span className='flex h-lh shrink-0 items-center text-foreground-muted'>{item.prefix}</span>}
                        <span className='flex min-w-0 flex-1 flex-col'>
                          <span className='truncate'>{item.label}</span>
                          {item.description && <span className='truncate text-sm text-foreground-muted'>{item.description}</span>}
                        </span>
                        {item.suffix && <span className='flex h-lh shrink-0 items-center ps-3 text-sm text-foreground-muted'>{item.suffix}</span>}
                      </>
                    )
                    const common = {
                      'id': optionId(item.value),
                      'role': 'option',
                      'aria-selected': selected,
                      'aria-disabled': item.disabled || undefined,
                      'tabIndex': -1,
                      'data-selected': selected || undefined,
                      'onPointerMove': () => !keyboardMove.current && !item.disabled && item.value !== current?.value && setActive(item.value),
                      'onMouseDown': (e: MouseEvent) => e.preventDefault(),
                      'className': option({ size, radius }),
                    }
                    return item.href && !item.disabled ?
                        <a
                          key={item.value}
                          href={item.href}
                          {...common}
                          onClick={(e) => {
                            if (item.onSelect) e.preventDefault()
                            item.onSelect?.()
                            onAction?.(item.value)
                            setOpen(false)
                          }}>
                          {content}
                        </a>
                      : <div key={item.value} {...common} onClick={() => run(item)}>
                          {content}
                        </div>
                  })}
                </div>
              )
            })}
          </div>
          {count === 0 && <p className={tm('px-4 text-center text-base text-foreground-muted', size === 'lg' ? 'py-12' : 'py-8')}>{t.empty}</p>}
          {/* the number of results, read out as it changes */}
          <p aria-live='polite' className='sr-only'>
            {query ? t.results(count) : ''}
          </p>
          {hints && (
            <div aria-hidden='true' className='flex shrink-0 items-center gap-4 border-t border-border px-3 py-2 text-sm text-foreground-muted max-sm:hidden'>
              <span className='flex items-center gap-1.5'>
                <Kbd size='sm'>↑</Kbd>
                <Kbd size='sm'>↓</Kbd>
                {t.move}
              </span>
              <span className='flex items-center gap-1.5'>
                <Kbd size='sm'>↵</Kbd>
                {t.select}
              </span>
              <span className='flex items-center gap-1.5'>
                <Kbd size='sm'>Esc</Kbd>
                {t.close}
              </span>
            </div>
          )}
        </div>
      </dialog>
    </>
  )
}
CommandPalette.displayName = 'CommandPalette'

export { CommandPalette }

//#endregion

//#region Types

/**
 * One thing the palette can find and run.
 */
export type CommandPaletteItem = {
  /**
   * Passed to `onAction`; unique within the palette.
   */
  value: string
  /**
   * The item's name, which the search looks in first.
   */
  label: string
  /**
   * A second line under the label.
   */
  description?: string
  /**
   * An icon before the label.
   */
  prefix?: ReactNode
  /**
   * Text after the label, usually a keyboard shortcut.
   */
  suffix?: ReactNode
  /**
   * Items with the same group are listed together under its name.
   */
  group?: string
  /**
   * More words it is found by, such as "settings" for "Preferences".
   */
  keywords?: string[]
  /**
   * A link to open.
   */
  href?: string
  /**
   * What the item does; `onAction` on the palette hears every item too.
   */
  onSelect?: () => void
  /**
   * Listed but dimmed: it can't be highlighted or run.
   */
  disabled?: boolean
}

/**
 * The palette's props, and every attribute of `<dialog>`.
 */
type Props = Omit<ComponentProps<'dialog'>, 'open' | 'children'> &
  VariantProps<typeof styles> &
  DialogProps & {
    /**
     * What it searches.
     */
    items: CommandPaletteItem[]
    /**
     * Called with the item's value when an item is chosen.
     */
    onAction?: (value: string) => void
    /**
     * The keys that open it from anywhere on the page: `mod` is ⌘ on a Mac and Ctrl elsewhere; `false` for none.
     */
    shortcut?: string | false
    /**
     * The row of keyboard hints at the bottom.
     */
    hints?: boolean
    /**
     * The words it uses, for other languages.
     */
    labels?: Partial<typeof LABELS>
  }

/**
 * Items listed together, under a name if they have one.
 */
type Group = {
  /**
   * The name above them; none for items without a group.
   */
  name?: string
  /**
   * The items, best match first.
   */
  items: CommandPaletteItem[]
}

//#endregion

//#region Constants

/**
 * The words it shows and reads out, in English.
 * Pass `labels` to translate them.
 */
const LABELS = {
  /**
   * The palette's name for screen readers.
   */
  title: 'Command palette',
  /**
   * Shown in the empty search box.
   */
  placeholder: 'Type a command or search…',
  /**
   * Shown when nothing matches.
   */
  empty: 'No results found.',
  /**
   * Says how many items match.
   *
   * @param count The number of items.
   * @returns The count in words: `3 results`.
   */
  results: (count: number) => `${count} ${count === 1 ? 'result' : 'results'}`,
  /**
   * The hint beside the ↑ and ↓ keys.
   */
  move: 'to move',
  /**
   * The hint beside the ↵ key.
   */
  select: 'to select',
  /**
   * The hint beside the Esc key.
   */
  close: 'to close',
}

/**
 * The search row's height, text and icon, by size.
 */
const INPUT = { sm: 'h-10 px-3 text-sm [&>svg]:size-3.5', md: 'h-12 px-4 text-base [&>svg]:size-4', lg: 'h-14 px-5 text-base [&>svg]:size-4.5' }

//#endregion

//#region Styles

/**
 * Near the top of the window, so the results grow downward without moving the search box. Opens over
 * 200ms, rising 8px from 96%; closes in 120ms, as Modal does. Reduced motion: it only fades.
 */
const styles = cva(
  [
    'fixed inset-x-0 top-[12vh] mx-auto mb-auto h-fit max-h-[min(32rem,calc(100dvh-24vh))] w-[calc(100vw-2rem)] overflow-hidden border border-border bg-surface p-0 text-foreground-primary shadow-xl outline-none',
    'opacity-0 open:opacity-100 starting:open:opacity-0',
    'motion-safe:translate-y-1 motion-safe:scale-[.98] motion-safe:open:translate-y-0 motion-safe:open:scale-100 motion-safe:starting:open:translate-y-2 motion-safe:starting:open:scale-[.96]',
    'transition-[opacity,translate,scale,display,overlay] transition-discrete duration-120 ease-in open:duration-200 open:ease-[cubic-bezier(.22,1,.36,1)]',
    'backdrop:bg-black/40 backdrop:opacity-0 backdrop:transition-[opacity,display,overlay] backdrop:transition-discrete backdrop:duration-120',
    'open:backdrop:opacity-100 open:backdrop:duration-200 starting:open:backdrop:opacity-0 dark:backdrop:bg-black/60',
  ],
  {
    variants: {
      size: { sm: 'max-w-md', md: 'max-w-xl', lg: 'max-w-2xl' },
      radius: { none: 'rounded-none', sm: 'rounded-sm', md: 'rounded-md', lg: 'rounded-xl' },
    },
    defaultVariants: { size: 'md', radius: 'sm' },
  }
)

/**
 * A result: tinted while highlighted, by the arrow keys or the pointer.
 */
const option = cva(['flex w-full shrink-0 cursor-pointer items-center gap-2 text-start text-foreground-primary no-underline outline-none select-none', 'data-selected:bg-surface-secondary aria-disabled:cursor-not-allowed aria-disabled:opacity-50'], {
  variants: {
    size: {
      sm: 'px-2 py-1 text-sm [&_svg]:size-3.5',
      md: 'px-2 py-2 text-base [&_svg]:size-4',
      lg: 'px-2.5 py-2.5 text-base [&_svg]:size-4.5',
    },
    radius: { none: 'rounded-none', sm: 'rounded-sm', md: 'rounded-md', lg: 'rounded-lg' },
  },
  defaultVariants: { size: 'md', radius: 'sm' },
})

//#endregion

//#region Helpers

/**
 * Scores how well an item matches the search.
 * The label starting with it beats a word in the label starting with it, which beats the label or a keyword holding it,
 * which beats its letters in order.
 *
 * @param item The item.
 * @param q The search, trimmed and in lower case.
 * @returns The score, from `5` for the best match down to `0` for none.
 */
function score(item: CommandPaletteItem, q: string) {
  const label = item.label.toLowerCase()
  if (label.startsWith(q)) return 5
  if (label.split(/[\s\-_/]+/).some((w) => w.startsWith(q))) return 4
  if (label.includes(q)) return 3
  const words = [item.description ?? '', ...(item.keywords ?? [])].join(' ').toLowerCase()
  if (words.split(/[\s\-_/]+/).some((w) => w.startsWith(q))) return 2
  if (words.includes(q)) return 1.5
  // letters in order, e.g. "nwp" for "New project"
  let at = 0
  for (const ch of label) if (ch === q[at]) at++
  return at === q.length ? 1 : 0
}

/**
 * Finds the items that match, best first.
 * Each group is led by its best match. With no search, the items stay as given.
 *
 * @param items Every item.
 * @param query The text in the search box.
 * @returns The matches, in their groups.
 */
function search(items: CommandPaletteItem[], query: string): Group[] {
  const q = query.trim().toLowerCase()
  const ranked =
    q ?
      items
        .map((item, i) => ({ item, i, s: score(item, q) }))
        .filter((r) => r.s > 0)
        .sort((a, b) => b.s - a.s || a.i - b.i)
        .map((r) => r.item)
    : items
  const groups: Group[] = []
  for (const item of ranked) {
    const group = groups.find((g) => g.name === item.group)
    if (group) group.items.push(item)
    else groups.push({ name: item.group, items: [item] })
  }
  return groups
}

/**
 * The magnifying glass before the search box.
 *
 * @returns The icon.
 */
const SearchIcon = () => (
  <svg viewBox='0 0 16 16' fill='none' stroke='currentColor' strokeWidth='1.5' strokeLinecap='round' aria-hidden='true' className='shrink-0 text-foreground-muted'>
    <circle cx='7' cy='7' r='4.5' />
    <path d='M10.5 10.5L14 14' />
  </svg>
)

//#endregion
