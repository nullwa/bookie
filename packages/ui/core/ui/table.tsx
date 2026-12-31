'use client'

import { type ComponentProps, type FC, type MouseEvent, type ReactElement, type ReactNode, Children, Fragment, createContext, isValidElement, useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Checkbox } from './checkbox'
import { useRadius, useSize } from '../utils/theme'
import { tm, cva, type VariantProps } from '../utils/tw-merge'

/**
 * What the development warnings read. Bundlers fill it in, and projects without Node's types don't know it.
 */
declare const process: { env: { NODE_ENV?: string } }

/**
 * // core/ui/table.tsx
 * Figma source: → Table;
 *
 * A table shows records in rows and their fields in columns, so people can scan, compare and sort them.
 * The parts are the real table elements (<table>, <thead>, <th>, <td>…), so screen readers announce rows and columns.
 *
 * A header with `sortKey` becomes a sort button. The table then sorts its own body rows by that column,
 * reading each cell's `value`, or its text; pass `manualSort` when the rows arrive sorted, for example from the server.
 * Rows with a `value` can be selected through a TableSelect cell, with a select-all box in the header.
 * The table scrolls sideways inside its frame when it is wider than its container, with a shadow on the side that has more.
 */
const Table: FC<Props> = ({
  variant,
  size,
  radius,
  striped = false,
  hoverable = false,
  stickyHeader = false,
  stickyColumn = false,
  loading = false,
  sort,
  defaultSort = null,
  onSortChange,
  manualSort = false,
  selected,
  defaultSelected,
  onSelectionChange,
  className,
  children,
  ...rest
}) => {
  size = useSize(size)
  radius = useRadius(radius, 'lg')
  const id = useId()
  const captionId = `${id}-caption`

  // sort: controlled with `sort`, else kept here
  const sortControlled = sort !== undefined
  const [ownSort, setOwnSort] = useState<Sort | null>(defaultSort)
  const current = sortControlled ? sort : ownSort
  const [announcement, setAnnouncement] = useState('')

  const toggle = useCallback(
    (column: string, label: string) => {
      // ascending → descending → back to the rows' own order
      const next: Sort | null =
        current?.column !== column ? { column, direction: 'ascending' }
        : current.direction === 'ascending' ? { column, direction: 'descending' }
        : null
      if (!sortControlled) setOwnSort(next)
      onSortChange?.(next)
      setAnnouncement(next ? `Sorted by ${label}, ${next.direction}.` : 'Sort cleared.')
    },
    [current, sortControlled, onSortChange]
  )

  // selection: controlled with `selected`, else kept here; rows with a `value` sign in, so select-all knows them all
  const selectionControlled = selected !== undefined
  const [ownSelection, setOwnSelection] = useState<string[]>(defaultSelected ?? [])
  const selection = selectionControlled ? selected : ownSelection
  const [rows, setRows] = useState<string[]>([])
  const register = useCallback((value: string) => {
    setRows((list) => (list.includes(value) ? list : [...list, value]))
    return () => setRows((list) => list.filter((v) => v !== value))
  }, [])
  const select = useCallback(
    (next: string[]) => {
      if (!selectionControlled) setOwnSelection(next)
      onSelectionChange?.(next)
    },
    [selectionControlled, onSelectionChange]
  )

  // where each sortable column sits, and how many columns there are: read from the header in the JSX (so the
  // server renders sorted rows too), then corrected from the DOM, which also covers headers wrapped in your own components
  const read = useMemo(() => readHeader(children), [children])
  const [measured, setMeasured] = useState<Columns | null>(null)
  const columns = measured ?? read

  const frame = useRef<HTMLDivElement>(null)
  const anchor = useRef<string | null>(null)
  useLayoutEffect(() => {
    const table = frame.current?.querySelector('table')
    const row = table?.tHead?.rows[0] ?? table?.tBodies[0]?.rows[0]
    if (!row) return
    const keys: Record<string, number> = {}
    let count = 0
    for (const cell of row.cells) {
      const key = (cell as HTMLElement).dataset.sortKey
      if (key) keys[key] = count
      count += cell.colSpan
    }
    // set only when it changed: this runs after every render, and an update that keeps the same value still counts as one
    if (!measured || measured.count !== count || !sameKeys(measured.keys, keys)) setMeasured({ keys, count })
  })

  // scrolling: focusable only when it scrolls, so keyboard users can scroll it with the arrow keys;
  // `edges` says which sides have more to show, for the shadows
  const [scrolls, setScrolls] = useState(false)
  const [edges, setEdges] = useState({ start: false, end: false })
  const [hasCaption, setHasCaption] = useState(false)
  const measure = useCallback(() => {
    const el = frame.current
    if (!el) return
    setScrolls(el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1)
    // scrollLeft runs negative in right-to-left pages
    const x = Math.abs(el.scrollLeft)
    const start = x > 1
    const end = x < el.scrollWidth - el.clientWidth - 1
    setEdges((prev) => (prev.start === start && prev.end === end ? prev : { start, end }))
  }, [])
  useEffect(() => {
    const el = frame.current
    if (!el) return
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    if (el.firstElementChild) observer.observe(el.firstElementChild)
    return () => observer.disconnect()
  }, [measure])

  const shared = useMemo(
    () => ({
      variant,
      size,
      striped,
      hoverable,
      stickyHeader,
      stickyColumn,
      sort: current,
      toggle,
      manualSort,
      columns,
      captionId,
      setHasCaption,
      selection,
      rows,
      register,
      select,
      frame,
      anchor,
    }),
    [variant, size, striped, hoverable, stickyHeader, stickyColumn, current, toggle, manualSort, columns, captionId, selection, rows, register, select]
  )

  return (
    <TableContext.Provider value={shared}>
      <div data-slot='table' className={tm(wrap({ variant, radius }), className)}>
        <div
          ref={frame}
          data-slot='table-scroll'
          data-scrolled={edges.start || undefined}
          role={scrolls && hasCaption ? 'region' : undefined}
          aria-labelledby={scrolls && hasCaption ? captionId : undefined}
          tabIndex={scrolls ? 0 : undefined}
          onScroll={measure}
          className={SCROLL}>
          <table aria-busy={loading || undefined} className={tm(table({ size, stickyColumn, loading }))} {...rest}>
            {children}
          </table>
        </div>

        {/* a soft shadow on each side that has more columns; a sticky first column draws its own edge instead */}
        <span aria-hidden='true' data-shown={(edges.start && !stickyColumn) || undefined} className={tm(SHADOW, 'inset-s-0 bg-linear-to-r rtl:bg-linear-to-l')} />
        <span aria-hidden='true' data-shown={edges.end || undefined} className={tm(SHADOW, 'inset-e-0 bg-linear-to-l rtl:bg-linear-to-r')} />

        <span aria-live='polite' className='sr-only'>
          {announcement}
        </span>
      </div>
    </TableContext.Provider>
  )
}
Table.displayName = 'Table'

const TableCaption: FC<CaptionProps> = ({ side = 'top', className, children, ...rest }) => {
  const { captionId, setHasCaption, variant } = useTable()
  useEffect(() => {
    setHasCaption?.(true)
    return () => setHasCaption?.(false)
  }, [setHasCaption])

  return (
    <caption id={captionId} data-slot='table-caption' className={tm(caption({ side, variant }), className)} {...rest}>
      {/* the caption is as wide as the table, so its text is what stays in view while a wide table scrolls */}
      <span className={tm('sticky inline-block', variant === 'card' ? 'inset-s-4' : 'inset-s-0')}>{children}</span>
    </caption>
  )
}
TableCaption.displayName = 'TableCaption'

const TableHeader: FC<ComponentProps<'thead'>> = ({ className, children, ...rest }) => (
  <SectionContext.Provider value='head'>
    <thead data-slot='table-header' className={className} {...rest}>
      {children}
    </thead>
  </SectionContext.Provider>
)
TableHeader.displayName = 'TableHeader'

const TableBody: FC<ComponentProps<'tbody'>> = ({ className, children, ...rest }) => {
  const { sort, manualSort, columns } = useTable()
  const at = sort ? columns.keys[sort.column] : undefined
  const rows = Children.toArray(children)
  const shown = sort && at !== undefined && !manualSort ? sortRows(rows, at, sort.direction) : rows

  return (
    <SectionContext.Provider value='body'>
      <tbody data-slot='table-body' className={className} {...rest}>
        {shown}
      </tbody>
    </SectionContext.Provider>
  )
}
TableBody.displayName = 'TableBody'

const TableFooter: FC<ComponentProps<'tfoot'>> = ({ className, children, ...rest }) => (
  <SectionContext.Provider value='foot'>
    <tfoot data-slot='table-footer' className={className} {...rest}>
      {children}
    </tfoot>
  </SectionContext.Provider>
)
TableFooter.displayName = 'TableFooter'

const TableRow: FC<RowProps> = ({ value, selected, disabled = false, className, children, ...rest }) => {
  const { variant, striped, hoverable, stickyColumn, selection = [], register } = useTable()
  const section = useContext(SectionContext)

  // a body row with a value can be selected, and counts for select-all unless it is disabled
  const selectable = section === 'body' && value !== undefined
  useEffect(() => {
    if (selectable && !disabled) return register?.(value)
  }, [selectable, disabled, value, register])
  const isSelected = selected ?? (selectable && selection.includes(value))

  return (
    <RowContext.Provider value={selectable ? { value, disabled, selected: isSelected } : null}>
      <tr
        data-slot='table-row'
        data-value={selectable ? value : undefined}
        data-selected={isSelected || undefined}
        data-disabled={disabled || undefined}
        className={tm(row({ section, striped, hoverable, pinned: stickyColumn ? variant : 'off' }), className)}
        {...rest}>
        {children}
      </tr>
    </RowContext.Provider>
  )
}
TableRow.displayName = 'TableRow'

const TableHead: FC<HeadProps> = ({ sortKey, align, scope, className, children, ...rest }) => {
  const { variant, size, stickyHeader, stickyColumn, sort, toggle } = useTable()
  const section = useContext(SectionContext)
  const inHead = section === 'head'
  const direction = sortKey && sort?.column === sortKey ? sort.direction : undefined

  return (
    <th
      data-slot='table-head'
      data-sort-key={sortKey}
      scope={scope ?? (inHead ? 'col' : 'row')}
      aria-sort={sortKey ? (direction ?? 'none') : undefined}
      className={tm(cell({ size, align }), head({ variant, section, sticky: inHead && stickyHeader, opaque: inHead && (stickyHeader || stickyColumn) }), className)}
      {...rest}>
      {sortKey ?
        <button type='button' onClick={(e) => toggle?.(sortKey, e.currentTarget.textContent ?? sortKey)} className={tm(sortButton({ align }))}>
          {children}
          <SortIcon direction={direction} />
        </button>
      : children}
    </th>
  )
}
TableHead.displayName = 'TableHead'

const TableCell: FC<CellProps> = ({ value: _value, align, truncate, className, children, ...rest }) => {
  const { size } = useTable()
  const section = useContext(SectionContext)

  return (
    <td data-slot='table-cell' className={tm(cell({ size, align }), body({ section }), className)} {...rest}>
      {truncate ?
        // one line, cut with an ellipsis; the full text shows on hover
        <span title={textOf(children) || undefined} className='block truncate' style={{ maxWidth: typeof truncate === 'string' ? truncate : '16rem' }}>
          {children}
        </span>
      : children}
    </td>
  )
}
TableCell.displayName = 'TableCell'

/**
 * The checkbox column. In the header it selects or clears every row; in a row with a `value` it selects that row.
 * Shift-click selects every row between the last one clicked and this one. Place it first in each row.
 */
const TableSelect: FC<SelectProps> = ({ label, className, ...rest }) => {
  const { variant, size, stickyHeader, stickyColumn, selection = [], rows = [], select, frame, anchor } = useTable()
  const section = useContext(SectionContext)
  const own = useContext(RowContext)
  const inHead = section === 'head'

  // the header box: checked when every row is, mixed when some are
  const all = rows.length > 0 && rows.every((v) => selection.includes(v))
  const some = !all && rows.some((v) => selection.includes(v))

  const onHeadClick = () => {
    const others = selection.filter((v) => !rows.includes(v))
    select?.(all ? others : [...others, ...rows])
  }

  const onRowClick = (e: MouseEvent<HTMLInputElement>) => {
    if (!own) return
    const turnOn = !own.selected
    let values = [own.value]
    // shift: the whole range from the last row clicked, in the order the rows are shown (sorted or not)
    if (e.shiftKey && anchor?.current && anchor.current !== own.value) {
      const order = [...(frame?.current?.querySelectorAll<HTMLElement>('tbody > tr[data-value]:not([data-disabled])') ?? [])].map((tr) => tr.dataset.value!)
      const a = order.indexOf(anchor.current)
      const b = order.indexOf(own.value)
      if (a !== -1 && b !== -1) values = order.slice(Math.min(a, b), Math.max(a, b) + 1)
    }
    if (anchor) anchor.current = own.value
    select?.(turnOn ? [...new Set([...selection, ...values])] : selection.filter((v) => !values.includes(v)))
  }

  // without a label, a row's box is named by the row's next cell: "Select Amara Okafor"
  const box = useRef<HTMLTableCellElement>(null)
  const [named, setNamed] = useState<string>()
  useLayoutEffect(() => {
    if (inHead || label) return
    const next = box.current?.nextElementSibling as HTMLElement | null
    const text = next?.textContent?.trim()
    if (text) setNamed(`Select ${text}`)
  }, [inHead, label])

  const Cell = inHead ? 'th' : 'td'
  // the box matches the text: 14px in sm and md tables (Checkbox sm), 16px in lg (Checkbox md)
  const boxSize = size === 'lg' ? 'md' : 'sm'

  if (!inHead && !own) return <Cell ref={box} className={tm(cell({ size }), body({ section }), 'w-px', className)} {...rest} />

  return (
    <Cell
      ref={box}
      data-slot='table-select'
      scope={inHead ? 'col' : undefined}
      className={tm(
        cell({ size }),
        inHead ? head({ variant, section, sticky: stickyHeader, opaque: stickyHeader || stickyColumn }) : body({ section }),
        // as narrow as the box; a row's box lines up under the header's
        'w-px leading-none [&>label]:inline-flex [&>label]:align-middle',
        className
      )}
      {...rest}>
      {inHead ?
        <Checkbox aria-label={label ?? 'Select all rows'} checked={all} indeterminate={some} disabled={rows.length === 0} onChange={onHeadClick} size={boxSize} />
      : <Checkbox aria-label={label ?? named ?? 'Select row'} checked={own!.selected} disabled={own!.disabled} onClick={onRowClick} onChange={noop} size={boxSize} />}
    </Cell>
  )
}
TableSelect.displayName = 'TableSelect'

/** One row across every column, for when there is nothing to show. Place it inside TableBody. */
const TableEmpty: FC<ComponentProps<'td'>> = ({ className, children, ...rest }) => {
  const { columns } = useTable()

  return (
    <tr data-slot='table-empty'>
      <td colSpan={columns.count || 1} className={tm('border-b border-separator px-4 py-10 text-center text-base text-foreground-muted', className)} {...rest}>
        {children}
      </td>
    </tr>
  )
}
TableEmpty.displayName = 'TableEmpty'

export { Table, TableCaption, TableHeader, TableBody, TableFooter, TableRow, TableHead, TableCell, TableSelect, TableEmpty }
export type { Sort }

// types
type Sort = { column: string; direction: 'ascending' | 'descending' }

type Props = ComponentProps<'table'> &
  VariantProps<typeof wrap> &
  Pick<VariantProps<typeof table>, 'size'> & {
    /** tints every other body row */
    striped?: boolean
    /** tints a body row under the pointer, for tables whose rows open something */
    hoverable?: boolean
    /** keeps the header row in view while the body scrolls; give the table a height, such as `className='max-h-80'` */
    stickyHeader?: boolean
    /** keeps the first column in view while the table scrolls sideways */
    stickyColumn?: boolean
    /** dims the rows and marks the table busy, while new rows load */
    loading?: boolean
    /** the sorted column and direction, when you control them; `null` for the rows' own order */
    sort?: Sort | null
    defaultSort?: Sort | null
    onSortChange?: (sort: Sort | null) => void
    /** the rows arrive sorted (from the server, say): the headers show the sort, but the rows aren't reordered */
    manualSort?: boolean
    /** the values of the selected rows, when you control them */
    selected?: string[]
    defaultSelected?: string[]
    onSelectionChange?: (selected: string[]) => void
  }

type CaptionProps = ComponentProps<'caption'> & {
  /** above the table (the default) or below it */
  side?: 'top' | 'bottom'
}

type RowProps = ComponentProps<'tr'> & {
  /** names the row for selection: its TableSelect box selects this value */
  value?: string
  /** highlights the row; overrides the table's selection for it */
  selected?: boolean
  /** a row that can't be selected: its box is disabled, and select-all skips it */
  disabled?: boolean
}

type HeadProps = Omit<ComponentProps<'th'>, 'align'> &
  VariantProps<typeof cell> & {
    /** makes the column sortable: the header becomes a button, and `sort.column` is this key */
    sortKey?: string
  }

type CellProps = Omit<ComponentProps<'td'>, 'align'> &
  VariantProps<typeof cell> & {
    /** what the cell sorts by, when its text isn't enough: a date, a number behind a formatted price, a badge */
    value?: string | number | Date | null
    /** keeps the cell to one line, cut with an ellipsis at 16rem, or at the width you give ('12rem', '30ch') */
    truncate?: boolean | string
  }

type SelectProps = Omit<ComponentProps<'td'>, 'children'> & {
  /** the box's accessible name; by default "Select all rows" in the header, and "Select" plus the next cell's text in a row */
  label?: string
}

type Columns = { keys: Record<string, number>; count: number }

// context
type Shared = Pick<VariantProps<typeof wrap>, 'variant'> &
  Pick<VariantProps<typeof table>, 'size'> & {
    striped: boolean
    hoverable: boolean
    stickyHeader: boolean
    stickyColumn: boolean
    sort: Sort | null
    toggle: (column: string, label: string) => void
    manualSort: boolean
    columns: Columns
    captionId: string
    setHasCaption: (has: boolean) => void
    selection: string[]
    rows: string[]
    register: (value: string) => () => void
    select: (next: string[]) => void
    frame: { current: HTMLDivElement | null }
    /** the last row clicked, where a shift-click range starts */
    anchor: { current: string | null }
  }
const TableContext = createContext<Partial<Shared> | null>(null)
const SectionContext = createContext<'head' | 'body' | 'foot'>('body')
const RowContext = createContext<{ value: string; disabled: boolean; selected: boolean } | null>(null)

const NO_COLUMNS: Columns = { keys: {}, count: 0 }
const useTable = () => {
  const ctx = useContext(TableContext)
  if (process.env.NODE_ENV !== 'production' && !ctx) console.warn('[Table]: place the table parts inside a <Table>.')
  return { ...ctx, columns: ctx?.columns ?? NO_COLUMNS }
}

// functions
const noop = () => {}

type El = ReactElement<{ children?: ReactNode; colSpan?: number; sortKey?: string; value?: unknown }>

/** The elements in `node`, with fragments and arrays opened. */
const elements = (node: ReactNode): El[] =>
  Children.toArray(node).flatMap((child) =>
    !isValidElement(child) ? []
    : child.type === Fragment ? elements((child as El).props.children)
    : [child as El]
  )

/**
 * Finds the header row in the JSX, the first row with a `sortKey` header, and notes where each sortable column sits.
 * It goes by props, not by component: parts rendered on the server reach the client as references, not as these functions.
 * Without sortable headers it counts the cells of the header's first row (the caption, all text, is skipped).
 */
const readHeader = (children: ReactNode): Columns => {
  const cells = findSortRow(children) ?? firstRow(children)
  if (!cells) return NO_COLUMNS
  const keys: Record<string, number> = {}
  let count = 0
  for (const el of cells) {
    if (el.props.sortKey) keys[el.props.sortKey] = count
    count += el.props.colSpan ?? 1
  }
  return { keys, count }
}

const firstRow = (children: ReactNode): El[] | null => {
  for (const section of elements(children)) {
    const cells = elements(elements(section.props.children)[0]?.props.children)
    if (cells.length) return cells
  }
  return null
}

const findSortRow = (node: ReactNode): El[] | null => {
  for (const el of elements(node)) {
    const kids = elements(el.props.children)
    if (kids.some((kid) => kid.props.sortKey)) return kids
    const deeper = findSortRow(el.props.children)
    if (deeper) return deeper
  }
  return null
}

const sameKeys = (a: Record<string, number>, b: Record<string, number>) => Object.keys(a).length === Object.keys(b).length && Object.keys(a).every((k) => a[k] === b[k])

/** The text inside a node, for sorting by what the cell shows. */
const textOf = (node: ReactNode): string =>
  node == null || typeof node === 'boolean' ? ''
  : typeof node === 'string' || typeof node === 'number' ? String(node)
  : Array.isArray(node) ? node.map(textOf).join('')
  : isValidElement(node) ? textOf((node as El).props.children)
  : ''

/** The sort value of the cell at column `at` in a row, counting `colSpan`. */
const valueAt = (row: ReactNode, at: number): string | number | null => {
  if (!isValidElement(row)) return null
  let col = 0
  for (const el of elements((row as El).props.children)) {
    const span = el.props.colSpan ?? 1
    if (at < col + span) {
      const raw = 'value' in el.props && el.props.value !== undefined ? el.props.value : textOf(el.props.children)
      if (raw == null) return null
      if (raw instanceof Date) return raw.getTime()
      if (typeof raw === 'number') return raw
      const text = String(raw).trim()
      return text === '' ? null : (toNumber(text) ?? text)
    }
    col += span
  }
  return null
}

// "1,200", "€ 45.50", "-3", "12%" read as numbers; anything with letters or more than one number stays text
const toNumber = (text: string) => {
  if (!/^[^\p{L}\d+-]{0,3}\s*[+-]?[\d,\s]*\.?\d+\s*[^\p{L}\d]{0,3}$/u.test(text)) return null
  const n = Number(text.replace(/[^\d.+-]/g, ''))
  return Number.isFinite(n) ? n : null
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })

/** Sorts rows by one column; empty cells always go last, and equal rows keep their order. */
const sortRows = (rows: ReactNode[], at: number, direction: Sort['direction']) => {
  const sign = direction === 'ascending' ? 1 : -1
  return rows
    .map((row) => ({ row, value: valueAt(row, at) }))
    .sort((a, b) => {
      if (a.value === null || b.value === null)
        return (
          a.value === b.value ? 0
          : a.value === null ? 1
          : -1
        )
      if (typeof a.value === 'number' && typeof b.value === 'number') return (a.value - b.value) * sign
      return collator.compare(String(a.value), String(b.value)) * sign
    })
    .map(({ row }) => row)
}

// the active arrow is dark; an unsorted column shows both, faint
const SortIcon = ({ direction }: { direction?: Sort['direction'] }) => (
  <svg viewBox='0 0 16 16' fill='none' stroke='currentColor' strokeWidth='1.5' strokeLinecap='round' strokeLinejoin='round' aria-hidden='true' className='size-3.5 shrink-0'>
    <path d='m5 6.5 3-3 3 3' className={tm('transition-opacity duration-120', direction === 'ascending' ? 'opacity-100' : 'opacity-35', direction === 'descending' && 'opacity-0')} />
    <path d='m5 9.5 3 3 3-3' className={tm('transition-opacity duration-120', direction === 'descending' ? 'opacity-100' : 'opacity-35', direction === 'ascending' && 'opacity-0')} />
  </svg>
)

// styles
// the frame holds the look and any height you give it; the scroll area inside fills it
const wrap = cva('relative flex w-full flex-col', {
  variants: {
    variant: {
      // lines between rows, no frame
      default: null,
      // one bordered box with a tinted header
      card: 'overflow-hidden border border-border bg-surface shadow-xs',
    },
    radius: { none: null, sm: null, md: null, lg: null },
  },
  compoundVariants: [
    { variant: 'card', radius: 'none', class: 'rounded-none' },
    { variant: 'card', radius: 'sm', class: 'rounded-sm' },
    { variant: 'card', radius: 'md', class: 'rounded-md' },
    { variant: 'card', radius: 'lg', class: 'rounded-lg' },
  ],
  defaultVariants: { variant: 'default', radius: 'sm' },
})

const SCROLL = tm(
  'group/scroll min-h-0 w-full overflow-auto scrollbar-thin',
  // drawn inside, since a card clips anything outside its corners
  'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-solid focus-visible:outline-foreground-primary'
)

const SHADOW = 'pointer-events-none absolute inset-y-0 z-2 w-6 from-black/8 to-transparent opacity-0 transition-opacity duration-150 data-shown:opacity-100 dark:from-black/40'

// separate borders, so a sticky header keeps its line; the last body row of a card loses its line to the frame
const table = cva('w-full border-separate border-spacing-0 text-foreground-primary tabular-nums [&>tbody:last-child>tr:last-child>*]:border-b-0', {
  variants: {
    size: {
      sm: 'text-sm',
      md: 'text-base',
      lg: 'text-base',
    },
    // the first cell of every row stays put; it takes its row's background, and draws an edge once the table has scrolled
    stickyColumn: {
      true: [
        '[&_tr>*:first-child]:sticky [&_tr>*:first-child]:inset-s-0 [&_tr>*:first-child]:z-1',
        '[&>tbody>tr>*:first-child]:bg-inherit [&>tfoot>tr>*:first-child]:bg-inherit [&>thead>tr>*:first-child]:z-2',
        '[&_tr>*:first-child]:border-e [&_tr>*:first-child]:border-e-transparent group-data-scrolled/scroll:[&_tr>*:first-child]:border-e-border',
      ],
      false: null,
    },
    // the rows fade back while new ones load, and can't be clicked
    loading: {
      true: '[&>tbody]:pointer-events-none [&>tbody]:opacity-50',
      false: null,
    },
  },
  defaultVariants: { size: 'md', stickyColumn: false, loading: false },
})

const caption = cva('pb-3 text-start text-sm text-foreground-muted', {
  variants: {
    side: { top: 'caption-top', bottom: 'caption-bottom pt-3 pb-0' },
    variant: { default: null, card: 'px-4 pt-3' },
  },
  compoundVariants: [{ variant: 'card', side: 'bottom', class: 'pb-3' }],
})

const cell = cva('text-start align-middle', {
  variants: {
    size: {
      sm: 'px-2 py-1.5',
      md: 'px-3 py-2.5',
      lg: 'px-4 py-3.5',
    },
    align: {
      start: 'text-start',
      center: 'text-center',
      end: 'text-end',
    },
  },
  defaultVariants: { size: 'md', align: 'start' },
})

// the sorted column's header is dark, the others muted
const head = cva('whitespace-nowrap aria-[sort=ascending]:text-foreground-primary aria-[sort=descending]:text-foreground-primary', {
  variants: {
    variant: { default: null, card: null },
    section: {
      head: 'border-b border-border text-sm font-medium text-foreground-muted',
      // a row header in the body: reads as the row's name
      body: 'border-b border-separator font-medium',
      foot: 'border-t border-border font-medium',
    },
    sticky: { true: 'sticky top-0 z-1', false: null },
    // a header that content scrolls under needs a fill
    opaque: { true: null, false: null },
  },
  compoundVariants: [
    { variant: 'card', section: 'head', class: 'bg-surface-secondary' },
    { variant: 'default', section: 'head', opaque: true, class: 'bg-background-main' },
  ],
  defaultVariants: { variant: 'default', section: 'head', sticky: false, opaque: false },
})

const body = cva('', {
  variants: {
    section: {
      head: 'border-b border-border text-sm font-medium text-foreground-muted',
      body: 'border-b border-separator',
      foot: 'border-t border-border font-medium',
    },
  },
  defaultVariants: { section: 'body' },
})

const row = cva('transition-[background-color] duration-120', {
  variants: {
    // selected: the `selected` prop, the table's selection, or a checked checkbox in the row's first cell
    section: { head: null, body: 'data-selected:bg-brand-alt! has-[>td:first-child_input[type=checkbox]:checked]:bg-brand-alt!', foot: null },
    striped: { true: null, false: null },
    hoverable: { true: null, false: null },
    // with a sticky column, rows carry their background so the pinned cell can take it
    pinned: { off: null, default: 'bg-background-main', card: 'bg-surface' },
  },
  compoundVariants: [
    { section: 'body', striped: true, class: 'even:bg-surface-secondary' },
    { section: 'body', hoverable: true, class: 'hover:bg-surface-secondary' },
    { section: 'body', striped: true, hoverable: true, class: 'hover:bg-surface-tertiary' },
    { section: 'head', pinned: ['default', 'card'], class: 'bg-transparent' },
  ],
  defaultVariants: { section: 'body', striped: false, hoverable: false, pinned: 'off' },
})

// the whole header is the button; the arrows follow the label, or lead it in a right-aligned column
const sortButton = cva(
  [
    'group/sort -mx-1 inline-flex items-center align-middle gap-1 rounded-sm px-1 font-medium cursor-pointer select-none',
    'transition-colors duration-120 hover:text-foreground-primary',
    'focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-foreground-primary',
  ],
  {
    variants: {
      align: { start: null, center: null, end: 'flex-row-reverse' },
    },
    defaultVariants: { align: 'start' },
  }
)
