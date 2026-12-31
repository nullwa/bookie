'use client'

import { type ComponentProps, type FC, type FocusEvent, type KeyboardEvent, type MouseEvent, type ReactNode, useEffect, useId, useRef, useState } from 'react'
import { Checkbox } from './checkbox'
import { useRadius, useSize } from '../utils/theme'
import { tm, cva, type VariantProps } from '../utils/tw-merge'

//#region Component

/**
 * // core/ui/tree.tsx
 * Figma source: → Tree;
 *
 * Nested items that open and close, such as files in folders, to look through or to pick from.
 * Items are plain data: an item with `items` of its own is a folder. `mode` decides what can be picked:
 * - `single`: one item, a folder too. It is highlighted.
 * - `multiple`: any number of items, with checkboxes. A folder's box checks everything in it, and shows a dash when only
 *   a part is checked; the value lists the items inside, never the folder.
 *
 * It follows the ARIA tree pattern: one stop for Tab, then the arrow keys, Home/End, typing to jump, Enter and Space.
 *
 * @param props The items, what is picked and open, the look, and every attribute of `<ul>`.
 * @returns The tree.
 */
const Tree: FC<Props> = (props) => {
  const {
    items,
    mode = 'single',
    value,
    defaultValue,
    onValueChange,
    expanded,
    defaultExpanded = [],
    onExpandedChange,
    lines = false,
    name,
    labels,
    state = 'default',
    size: sizeProp,
    radius: radiusProp,
    className,
    onClick,
    onKeyDown,
    onFocus,
    ...rest
  } = props as AllProps
  const size = useSize(sizeProp)
  const radius = useRadius(radiusProp, 'lg')

  const multiple = mode === 'multiple'
  const root = useRef<HTMLUListElement>(null)

  const [ownPicked, setOwnPicked] = useState(() => toList(defaultValue))
  const picked = new Set(value === undefined ? ownPicked : toList(value))
  const [ownOpen, setOwnOpen] = useState(() => (defaultExpanded === 'all' ? foldersOf(items) : defaultExpanded))
  const open = new Set(expanded ?? ownOpen)

  // every row on screen, in order: what the arrow keys walk through
  const rows = rowsOf(items, open)
  const [active, setActive] = useState<string>()
  // the one row Tab stops at: the last one used, else the first one picked, else the first
  const stop = (rows.find((r) => r.item.value === active) ?? rows.find((r) => picked.has(r.item.value)) ?? rows[0])?.item.value

  const setOpen = (values: string[], next: boolean) => {
    const list = next ? [...new Set([...open, ...values])] : [...open].filter((v) => !values.includes(v))
    if (expanded === undefined) setOwnOpen(list)
    onExpandedChange?.(list)
  }

  const pick = ({ item, disabled }: Row) => {
    if (disabled) return
    if (!multiple) {
      if (picked.has(item.value)) return
      if (value === undefined) setOwnPicked([item.value])
      return (onValueChange as ((v: string) => void) | undefined)?.(item.value)
    }
    // a folder stands for what is in it, without what is disabled
    const inside = leavesOf(item).filter((leaf) => !leaf.disabled)
    const all = inside.every((leaf) => picked.has(leaf.value))
    const next = new Set(picked)
    for (const leaf of inside) {
      if (all) next.delete(leaf.value)
      else next.add(leaf.value)
    }
    // in the order of the tree; values it doesn't know, such as items still to load, are kept at the end
    const known = items.flatMap((i) => leavesOf(i)).map((leaf) => leaf.value)
    const list = [...known.filter((v) => next.has(v)), ...[...next].filter((v) => !known.includes(v))]
    if (value === undefined) setOwnPicked(list)
    ;(onValueChange as ((v: string[]) => void) | undefined)?.(list)
  }

  // what a click on a row or Enter does: a folder opens or closes, and is picked as well when one item can be
  const activate = (row: Row) => {
    if (row.item.items) setOpen([row.item.value], !open.has(row.item.value))
    if (!row.item.items || !multiple) pick(row)
  }

  const rowOf = (el: Element | null | undefined) => rows.find((r) => r.item.value === (el as HTMLElement | null)?.dataset.value)

  const handleClick = (e: MouseEvent<HTMLUListElement>) => {
    onClick?.(e)
    const target = e.target as HTMLElement
    const line = target.closest('[data-slot=tree-row]')
    const row = rowOf(line?.parentElement)
    // a button or a link in a row keeps its click to itself
    if (e.defaultPrevented || !row || target.closest('a, button, input')) return
    if (target.closest('[data-slot=tree-check]')) pick(row)
    else if (target.closest('[data-slot=tree-chevron]')) setOpen([row.item.value], !open.has(row.item.value))
    else activate(row)
  }

  const handleFocus = (e: FocusEvent<HTMLUListElement>) => {
    onFocus?.(e)
    const row = rowOf(e.target)
    if (row) setActive(row.item.value)
  }

  const typed = useRef({ text: '', at: 0 })
  const handleKeyDown = (e: KeyboardEvent<HTMLUListElement>) => {
    onKeyDown?.(e)
    const row = rowOf(e.target as HTMLElement)
    if (e.defaultPrevented || !row || e.ctrlKey || e.metaKey || e.altKey) return

    const at = rows.indexOf(row)
    const { item, parent } = row
    const isOpen = !!item.items && open.has(item.value)
    const go = (to: Row | undefined) => {
      if (!to) return
      const all = root.current?.querySelectorAll<HTMLElement>('[data-slot=tree-item]') ?? []
      ;[...all].find((el) => el.dataset.value === to.item.value)?.focus()
    }
    // right opens and left closes, and the other way round in right-to-left text
    const rtl = getComputedStyle(e.currentTarget).direction === 'rtl'
    const key =
      rtl && e.key === 'ArrowRight' ? 'ArrowLeft'
      : rtl && e.key === 'ArrowLeft' ? 'ArrowRight'
      : e.key

    switch (key) {
      case 'ArrowDown':
        go(rows[at + 1])
        break
      case 'ArrowUp':
        go(rows[at - 1])
        break
      case 'Home':
        go(rows[0])
        break
      case 'End':
        go(rows.at(-1))
        break
      case 'ArrowRight':
        if (item.items && !isOpen) setOpen([item.value], true)
        else if (isOpen && rows[at + 1]?.parent === item) go(rows[at + 1])
        break
      case 'ArrowLeft':
        if (isOpen) setOpen([item.value], false)
        else go(rows.find((r) => r.item === parent))
        break
      case 'Enter':
        activate(row)
        break
      case ' ':
        pick(row)
        break
      case '*':
        // every folder beside this one
        setOpen(
          rows.filter((r) => r.parent === parent && r.item.items).map((r) => r.item.value),
          true
        )
        break
      default: {
        // typing jumps to the next row that starts with what was typed
        if (e.key.length !== 1) return
        typed.current = { text: (Date.now() - typed.current.at < 500 ? typed.current.text : '') + e.key.toLowerCase(), at: Date.now() }
        const { text } = typed.current
        const from = text.length === 1 ? at + 1 : at
        go([...rows.slice(from), ...rows.slice(0, from)].find((r) => textOf(r.item).toLowerCase().startsWith(text)))
      }
    }
    e.preventDefault()
  }

  // a form reset brings the first picks back; the count draws the checkboxes anew, as the reset changes them too
  const [resets, setResets] = useState(0)
  const first = useRef(defaultValue)
  useEffect(() => {
    const form = root.current?.closest('form')
    if (!form) return
    const reset = () =>
      setTimeout(() => {
        setOwnPicked(toList(first.current))
        setResets((n) => n + 1)
      })
    form.addEventListener('reset', reset)
    return () => form.removeEventListener('reset', reset)
  }, [])

  const shared: Shared = { multiple, picked, open, stop, lines, resets, state, size, radius, empty: labels?.empty ?? LABELS.empty }
  return (
    <>
      <ul ref={root} role='tree' data-slot='tree' data-mode={mode} onClick={handleClick} onKeyDown={handleKeyDown} onFocus={handleFocus} className={tm('m-0 flex w-full list-none flex-col p-0', className)} {...rest}>
        {items.map((item) => (
          <Branch key={item.value} item={item} level={1} disabled={!!item.disabled} shared={shared} />
        ))}
      </ul>
      {name && [...picked].map((v) => <input key={v} type='hidden' name={name} value={v} />)}
    </>
  )
}
Tree.displayName = 'Tree'

export { Tree }

//#endregion

//#region Types

/**
 * One item of a tree.
 */
export type TreeItem = {
  /**
   * Names the item in the values; each one is used once in the whole tree.
   */
  value: string
  /**
   * What it says.
   */
  label: ReactNode
  /**
   * The label as plain text, for typing to jump, when `label` isn't a string.
   */
  textValue?: string
  /**
   * An icon before the label.
   */
  prefix?: ReactNode
  /**
   * At the end of the row: a count, a badge or a small button.
   */
  suffix?: ReactNode
  /**
   * Dims the item, and everything in it, and stops them from being picked; a folder still opens.
   */
  disabled?: boolean
  /**
   * What is in it, which makes it a folder; an empty list says so when it is opened.
   */
  items?: TreeItem[]
}

/**
 * The look: the rows' height and corners, and the colour of what is picked.
 */
type Look = VariantProps<typeof row>

/**
 * The props of both modes, and every attribute of `<ul>`.
 */
type Base = Omit<ComponentProps<'ul'>, 'defaultValue' | 'onChange' | 'children' | 'ref'> &
  Look & {
    /**
     * The items at the top, each with its own inside.
     */
    items: TreeItem[]
    /**
     * The values of the open folders, controlled.
     */
    expanded?: string[]
    /**
     * The folders open at first, or `all` of them.
     */
    defaultExpanded?: string[] | 'all'
    /**
     * Called with every open folder when one opens or closes: the moment to load what is in it.
     */
    onExpandedChange?: (expanded: string[]) => void
    /**
     * A thin line down each open folder, to follow deep levels.
     */
    lines?: boolean
    /**
     * Sends what is picked with a form: one field per value.
     */
    name?: string
    /**
     * The words the tree shows by itself; pass the ones to change, such as a translation.
     */
    labels?: Partial<typeof LABELS>
  } & ({ 'aria-label': string } | { 'aria-labelledby': string })

/**
 * The tree's props, by `mode`.
 */
type Props = Base &
  (
    | {
        /**
         * One item (the default).
         */
        mode?: 'single'
        /**
         * The picked item, controlled; `null` for none.
         */
        value?: string | null
        /**
         * The item picked at first.
         */
        defaultValue?: string | null
        /**
         * Called with the item the user picks.
         */
        onValueChange?: (value: string) => void
      }
    | {
        /**
         * Any number of items, with checkboxes.
         */
        mode: 'multiple'
        /**
         * The checked items, controlled; never a folder that has items.
         */
        value?: string[]
        /**
         * The items checked at first.
         */
        defaultValue?: string[]
        /**
         * Called with every checked item, in the order of the tree.
         */
        onValueChange?: (value: string[]) => void
      }
  )

/**
 * Every prop of every mode, as optional: what the body reads.
 */
type AllProps = Omit<Base, 'aria-label' | 'aria-labelledby'> & {
  /**
   * How many items can be picked.
   */
  mode?: 'single' | 'multiple'
  /**
   * What is picked, controlled.
   */
  value?: string | string[] | null
  /**
   * What is picked at first.
   */
  defaultValue?: string | string[] | null
  /**
   * Called when the user picks.
   */
  onValueChange?: (value: never) => void
}

/**
 * An item on screen, and where it is.
 */
type Row = {
  /**
   * The item.
   */
  item: TreeItem
  /**
   * The folder it is in; none at the top.
   */
  parent?: TreeItem
  /**
   * Whether it, or a folder it is in, is disabled.
   */
  disabled: boolean
}

/**
 * What the tree gives to every {@link Branch}.
 */
type Shared = Look & {
  /**
   * Whether it has checkboxes.
   */
  multiple: boolean
  /**
   * The picked values.
   */
  picked: Set<string>
  /**
   * The values of the open folders.
   */
  open: Set<string>
  /**
   * The value of the row Tab stops at.
   */
  stop: string | undefined
  /**
   * Whether open folders have a line down their items.
   */
  lines: boolean
  /**
   * How many times the form was reset.
   */
  resets: number
  /**
   * What an empty folder says.
   */
  empty: string
}

/**
 * What {@link Branch} takes.
 */
type BranchProps = Pick<Row, 'item' | 'disabled'> & {
  /**
   * How deep it is, from `1`.
   */
  level: number
  /**
   * What is the same for the whole tree.
   */
  shared: Shared
}

//#endregion

//#region Constants

/**
 * The words the tree shows by itself.
 */
const LABELS = {
  /**
   * In an open folder with nothing in it.
   */
  empty: 'Empty',
}

/**
 * Where a level starts: its row's padding, and a chevron and a gap for each folder it is in.
 */
const INDENT = 'calc(var(--spacing) * 2 + (var(--level) - 1) * var(--spacing) * 5.5)'

//#endregion

//#region Styles

/**
 * One row.
 * It is as wide as the tree at every level, so the highlight and the pressable area are too.
 */
const row = cva(
  [
    'group/row flex cursor-pointer items-center gap-1.5 pe-2 text-foreground-primary select-none',
    'transition-[background-color] duration-120 hover:duration-150',
    // focus is on the item, which holds the rows inside too: only its own row draws the ring
    '[:focus-visible>&]:outline-2 [:focus-visible>&]:-outline-offset-2 [:focus-visible>&]:outline-solid [:focus-visible>&]:outline-foreground-primary',
  ],
  {
    variants: {
      // picked, in `single`: the state's tint, as on Badge's `filled`
      state: {
        default: 'data-picked:bg-surface-tertiary',
        brand: 'data-picked:bg-brand-alt data-picked:text-brand-alt-foreground',
        error: 'data-picked:bg-error-alt data-picked:text-error-alt-foreground',
        success: 'data-picked:bg-success-alt data-picked:text-success-alt-foreground',
        warning: 'data-picked:bg-warning-alt data-picked:text-warning-alt-foreground',
        info: 'data-picked:bg-info-alt data-picked:text-info-alt-foreground',
      },
      // the heights of fields and buttons
      size: {
        sm: 'h-7 text-sm [&_svg]:size-3.5',
        md: 'h-8 text-base [&_svg]:size-4',
        lg: 'h-9 text-base [&_svg]:size-4',
      },
      radius: { none: 'rounded-none', sm: 'rounded-sm', md: 'rounded-md', lg: 'rounded-lg' },
    },
    defaultVariants: { state: 'default', size: 'md', radius: 'sm' },
  }
)

//#endregion

//#region Helpers

/**
 * An item, and the items in it.
 * They are rendered the first time it opens, so a large tree starts light, and stay while it closes.
 *
 * @param props The item, its level, and what the whole tree shares.
 * @returns The item's `<li>`.
 */
const Branch = ({ item, level, disabled, shared }: BranchProps) => {
  const { multiple, picked, open, stop, lines, resets, state, size, radius, empty } = shared
  const labelId = useId()
  const isOpen = !!item.items && open.has(item.value)
  const [used, setUsed] = useState(isOpen)
  if (isOpen && !used) setUsed(true)

  const inside = multiple ? leavesOf(item) : []
  const count = inside.filter((leaf) => picked.has(leaf.value)).length
  const checked = multiple && count === inside.length
  const mixed = count > 0 && !checked
  const isPicked = !multiple && picked.has(item.value)

  return (
    <li
      role='treeitem'
      data-slot='tree-item'
      data-value={item.value}
      tabIndex={stop === item.value ? 0 : -1}
      aria-level={level}
      aria-labelledby={labelId}
      aria-expanded={item.items ? isOpen : undefined}
      aria-selected={multiple ? undefined : isPicked}
      aria-checked={
        !multiple ? undefined
        : mixed ?
          'mixed'
        : checked
      }
      aria-disabled={disabled || undefined}
      className='m-0 p-0 outline-none'>
      <div
        data-slot='tree-row'
        data-picked={isPicked || undefined}
        style={{ '--level': level, 'paddingInlineStart': INDENT } as ComponentProps<'div'>['style']}
        className={tm(row({ state, size, radius }), !isPicked && 'hover:bg-surface-secondary', disabled && 'opacity-60', disabled && !item.items && 'cursor-not-allowed')}>
        {/* as wide without a chevron, so the labels of one level line up */}
        <span data-slot={item.items ? 'tree-chevron' : undefined} className='flex h-full w-4 shrink-0 items-center justify-center text-foreground-muted'>
          {item.items && <Chevron open={isOpen} />}
        </span>
        {multiple && (
          // drawn only: the item itself is the control, and says whether it is checked
          <span data-slot='tree-check' className={tm('flex h-full shrink-0 items-center', disabled && 'cursor-not-allowed')}>
            <span inert className='flex'>
              <Checkbox key={resets} aria-label={textOf(item)} checked={checked} indeterminate={mixed} readOnly state={state} size={size} radius={radius} />
            </span>
          </span>
        )}
        {item.prefix && <span className='flex shrink-0 items-center text-foreground-muted group-data-picked/row:text-current'>{item.prefix}</span>}
        <span id={labelId} className='min-w-0 flex-1 truncate'>
          {item.label}
        </span>
        {item.suffix && <span className='flex shrink-0 items-center text-sm text-foreground-muted group-data-picked/row:text-current'>{item.suffix}</span>}
      </div>

      {item.items && (
        // rows 0fr → 1fr animates to the content's own height, as in Accordion; `inert` keeps closed items out of reach
        <div
          role='none'
          inert={!isOpen}
          className={tm('grid motion-safe:transition-[grid-template-rows,opacity]', isOpen ? 'grid-rows-[1fr] opacity-100 motion-safe:duration-180 motion-safe:ease-out' : 'grid-rows-[0fr] opacity-0 motion-safe:duration-120 motion-safe:ease-in')}>
          <ul role='group' className='relative m-0 flex min-h-0 list-none flex-col overflow-hidden p-0'>
            {used && item.items.map((child) => <Branch key={child.value} item={child} level={level + 1} disabled={disabled || !!child.disabled} shared={shared} />)}
            {used && item.items.length === 0 && (
              <li role='none' style={{ '--level': level + 1, 'paddingInlineStart': `calc(${INDENT} + var(--spacing) * 5.5)` } as ComponentProps<'li'>['style']} className={tm(row({ size }), 'm-0 cursor-default text-foreground-muted')}>
                {empty}
              </li>
            )}
            {/* under the middle of the folder's chevron */}
            {lines && <li aria-hidden='true' style={{ '--level': level, 'insetInlineStart': `calc(${INDENT} + var(--spacing) * 2)` } as ComponentProps<'li'>['style']} className='pointer-events-none absolute inset-y-0 m-0 w-px bg-separator-secondary p-0' />}
          </ul>
        </div>
      )}
    </li>
  )
}

/**
 * The arrow of a folder, which turns down when it opens.
 *
 * @param props Whether the folder is open.
 * @returns The icon.
 */
const Chevron = ({ open }: { open: boolean }) => (
  <svg
    viewBox='0 0 16 16'
    fill='none'
    stroke='currentColor'
    strokeWidth='1.5'
    strokeLinecap='round'
    strokeLinejoin='round'
    aria-hidden='true'
    className={tm('motion-safe:transition-[rotate] motion-safe:duration-180 motion-safe:ease-out', open ? 'rotate-90' : 'rtl:rotate-180')}>
    <path d='m6 4 4 4-4 4' />
  </svg>
)

/**
 * Lists the items on screen: the ones at the top, and the ones in open folders.
 *
 * @param items The items of one level.
 * @param open The values of the open folders.
 * @param parent The folder they are in.
 * @param disabled Whether that folder is disabled.
 * @returns The rows, from top to bottom.
 */
const rowsOf = (items: TreeItem[], open: Set<string>, parent?: TreeItem, disabled = false): Row[] =>
  items.flatMap((item) => {
    const row = { item, parent, disabled: disabled || !!item.disabled }
    return [row, ...(item.items && open.has(item.value) ? rowsOf(item.items, open, item, row.disabled) : [])]
  })

/**
 * Finds what an item's checkbox stands for: every item in it at any depth, or itself when there are none.
 *
 * @param item The item.
 * @param disabled Whether a folder it is in is disabled.
 * @returns The values, and whether each one is disabled.
 */
const leavesOf = (item: TreeItem, disabled = false): { value: string; disabled: boolean }[] => {
  const off = disabled || !!item.disabled
  return item.items?.length ? item.items.flatMap((child) => leavesOf(child, off)) : [{ value: item.value, disabled: off }]
}

/**
 * Lists every folder of the tree.
 *
 * @param items The items of one level.
 * @returns Their values, at every depth.
 */
const foldersOf = (items: TreeItem[]): string[] => items.flatMap((item) => (item.items ? [item.value, ...foldersOf(item.items)] : []))

/**
 * Reads an item's label as text.
 *
 * @param item The item.
 * @returns Its `textValue`, else its label, else its value.
 */
const textOf = (item: TreeItem) => item.textValue ?? (typeof item.label === 'string' ? item.label : item.value)

/**
 * Makes one value, several or none a list.
 *
 * @param value What was handed in.
 * @returns The list.
 */
const toList = (value: string | string[] | null | undefined): string[] => (Array.isArray(value) ? value : value == null ? [] : [value])

//#endregion
