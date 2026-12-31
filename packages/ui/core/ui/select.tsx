'use client'

import { type ComponentProps, type FC, type FormEvent, type KeyboardEvent, type ReactNode, type MouseEvent as ReactMouseEvent, Fragment, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { FieldMessage, messageId } from './field-message'
import { Label } from './label'
import { Separator } from './separator'
import { EDGE, followAnchor, placeBeside, roomAround, windowSize } from '../utils/position'
import { useRadius, useSize } from '../utils/theme'
import { tm, cva, type VariantProps } from '../utils/tw-merge'

//#region Component

/**
 * // core/ui/select.tsx
 * Figma source: → Select;
 *
 * One list for three jobs, set by `mode`:
 * - `select`: a field that opens a list to pick from. Add `searchable` for a search box in the list.
 * - `combobox`: a text field that filters the list as you type. Add `creatable` to accept new values.
 * - `menu`: a button that opens a list of actions or links; it holds no value.
 *
 * Any mode takes `multiple`. Options are plain data (value, label, description, prefix, group…), and a label
 * can be any element. The list is a popover in the browser's top layer, so no `overflow` can clip it.
 * Focus, the arrow keys, Home/End, typing to jump, Enter, Escape and Tab all follow the ARIA patterns.
 *
 * @param props The mode, the options, the value, the texts, the look, and every attribute of `<div>`.
 * @returns The label, the field, the hint or error under it, and the list.
 */
const Select: FC<Props> = (props) => {
  const {
    mode = 'select',
    options,
    multiple,
    searchable,
    creatable,
    clearable,
    filter = true,
    loading,
    value,
    defaultValue,
    onValueChange,
    onSearchChange,
    onOpenChange,
    renderOption,
    label,
    description,
    error,
    placeholder,
    emptyText = 'No results',
    'labels': labelsProp,
    'trigger': triggerContent,
    name,
    required,
    disabled,
    maxHeight = 288,
    variant,
    state,
    size: sizeProp,
    radius: radiusProp,
    className,
    'aria-label': ariaLabel,
    id,
    ...rest
  } = props as AllProps
  const size = useSize(sizeProp)
  const radius = useRadius(radiusProp)
  const t = { ...LABELS, ...labelsProp }

  const isMenu = mode === 'menu'
  const isCombo = mode === 'combobox'
  const hasSearch = !!searchable && !isCombo
  const multi = !!multiple && !isMenu

  const autoId = useId()
  const triggerId = id ?? `${autoId}-trigger`
  const listId = `${autoId}-list`
  const labelId = `${autoId}-label`
  const optionId = (key: string) => `${autoId}-o-${key.replace(/[^\w-]/g, '_')}`

  const root = useRef<HTMLDivElement>(null)
  const field = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement & HTMLInputElement>(null)
  const pop = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)

  // ─── value: one list for single and multiple ─────────────────────────────────
  const controlled = value !== undefined
  const [own, setOwn] = useState<string[]>(() => toList(defaultValue))
  const selected =
    isMenu ? []
    : controlled ? toList(value)
    : own
  const [created, setCreated] = useState<Option[]>([])

  const setSelected = (next: string[]) => {
    if (!controlled) setOwn(next)
    ;(onValueChange as ((v: string | string[] | null) => void) | undefined)?.(multi ? next : (next[0] ?? null))
    setMessage(undefined)
  }

  // ─── open, query, active option ─────────────────────────────────────────────
  const [open, setOpenState] = useState(false)
  const [query, setQuery] = useState('')
  // a single combobox shows the chosen label until the person types
  const [typing, setTyping] = useState(false)
  const [active, setActive] = useState<string | null>(null)

  const all = useMemo(() => [...options, ...created.filter((c) => !options.some((o) => o.value === c.value))], [options, created])
  const byValue = useMemo(() => new Map(all.map((o) => [o.value, o])), [all])

  const q = query.trim().toLowerCase()
  const filtered = filter && q ? all.filter((o) => textOf(o).toLowerCase().includes(q)) : all
  const canCreate = !!creatable && !isMenu && q !== '' && !all.some((o) => textOf(o).toLowerCase() === q)
  const CREATE = '\u0000create'
  // the options the keyboard can land on, in order
  const keys = [...filtered.filter((o) => !o.disabled).map((o) => o.value), ...(canCreate ? [CREATE] : [])]

  const setOpen = useCallback(
    (next: boolean) => {
      setOpenState(next)
      onOpenChange?.(next)
    },
    [onOpenChange]
  )

  const openList = (at: 'first' | 'last' | 'selected' = 'selected') => {
    if (disabled || open) return
    const start =
      at === 'first' ? keys[0]
      : at === 'last' ? keys[keys.length - 1]
      : (selected.find((v) => keys.includes(v)) ?? keys[0])
    setActive(start ?? null)
    setOpen(true)
  }

  const close = useCallback(
    (returnFocus: boolean) => {
      setOpen(false)
      setQuery('')
      setTyping(false)
      onSearchChange?.('')
      if (returnFocus) triggerRef.current?.focus({ preventScroll: true })
    },
    [setOpen, onSearchChange]
  )

  const changeQuery = (next: string) => {
    setQuery(next)
    setTyping(true)
    onSearchChange?.(next)
    if (!open) setOpen(true)
    // the first match becomes active, so Enter picks it
    const nq = next.trim().toLowerCase()
    const first = (filter && nq ? all.filter((o) => textOf(o).toLowerCase().includes(nq)) : all).find((o) => !o.disabled)
    setActive(first?.value ?? (creatable && nq ? CREATE : null))
  }

  const choose = (key: string) => {
    if (key === CREATE) {
      const text = query.trim()
      const option = { value: text, label: text }
      setCreated((c) => [...c, option])
      setSelected(multi ? [...selected, text] : [text])
      setQuery('')
      setTyping(false)
      setActive(text)
      if (!multi) close(true)
      return
    }
    const option = byValue.get(key)
    if (!option || option.disabled) return
    if (isMenu) {
      option.onSelect?.()
      ;(onValueChange as ((v: string) => void) | undefined)?.(key)
      close(true)
      return
    }
    if (multi) {
      setSelected(selected.includes(key) ? selected.filter((v) => v !== key) : [...selected, key])
      // a multiple combobox empties its search after each pick, ready for the next
      if (isCombo) {
        setQuery('')
        setTyping(false)
      }
    } else {
      setSelected([key])
      close(true)
    }
  }

  const move = (by: number) => {
    if (!keys.length) return
    const at = active ? keys.indexOf(active) : -1
    setActive(
      keys[
        at === -1 ?
          by > 0 ?
            0
          : keys.length - 1
        : (at + by + keys.length) % keys.length
      ]
    )
  }

  // typing a letter on the list jumps to the next option that starts with it
  const typeahead = useRef({ text: '', at: 0 })
  const jump = (char: string) => {
    const now = Date.now()
    const buffer = now - typeahead.current.at < 500 ? typeahead.current.text + char : char
    typeahead.current = { text: buffer, at: now }
    const from = active ? keys.indexOf(active) + (buffer.length === 1 ? 1 : 0) : 0
    const ordered = [...keys.slice(from), ...keys.slice(0, from)]
    const hit = ordered.find((k) => k !== CREATE && textOf(byValue.get(k)!).toLowerCase().startsWith(buffer.toLowerCase()))
    if (hit) {
      setActive(hit)
      if (!open) openList()
    }
  }

  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    const inText = (e.target as HTMLElement).tagName === 'INPUT'
    switch (e.key) {
      case 'ArrowDown':
      case 'ArrowUp':
        e.preventDefault()
        if (!open) openList(e.key === 'ArrowDown' ? 'selected' : 'last')
        else move(e.key === 'ArrowDown' ? 1 : -1)
        return
      case 'Home':
      case 'End':
        if (!open || inText) return
        e.preventDefault()
        setActive((e.key === 'Home' ? keys[0] : keys[keys.length - 1]) ?? null)
        return
      case 'Enter':
        if (!open) {
          if (inText) openList()
          return
        }
        e.preventDefault()
        // a click on the element itself, so links navigate and every option takes the same path
        if (active) document.getElementById(optionId(active))?.click()
        return
      case ' ':
        if (inText || !open) return
        e.preventDefault()
        if (active) document.getElementById(optionId(active))?.click()
        return
      case 'Escape':
        if (!open) {
          // a second Escape in a combobox clears what was typed
          if (isCombo && query) changeQuery('')
          return
        }
        e.preventDefault()
        e.stopPropagation()
        close(true)
        return
      case 'Tab':
        if (open) close(!isCombo)
        return
      case 'Backspace':
        // in a multiple combobox, Backspace in an empty field removes the last pick
        if (isCombo && multi && query === '' && selected.length) setSelected(selected.slice(0, -1))
        return
      default:
        if (!inText && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) jump(e.key)
    }
  }

  // ─── the popover: opened in the top layer, placed under the field, flipped up when there is no room ────
  const place = useCallback(() => {
    const el = pop.current
    const anchor = field.current
    if (!el || !anchor) return
    const a = anchor.getBoundingClientRect()
    const free = roomAround(a, GAP)
    const up = free.bottom < Math.min(el.scrollHeight, maxHeight) && free.top > free.bottom
    // a long list shrinks to the room there is, and scrolls
    el.style.maxHeight = `${Math.max(120, Math.min(maxHeight, up ? free.top : free.bottom))}px`
    el.style.minWidth = `${Math.max(a.width, isMenu ? 180 : 0)}px`
    // a menu wider than the room beside its button lines up with the button's other edge
    const { width } = el.getBoundingClientRect()
    const crosses = isMenu && (getComputedStyle(el).direction === 'rtl' ? a.right - width < EDGE : a.left + width > windowSize().width - EDGE)
    el.dataset.side = placeBeside(el, a, { side: up ? 'top' : 'bottom', align: crosses ? 'end' : 'start', gap: GAP, flip: false, stay: false })
  }, [maxHeight, isMenu])

  useLayoutEffect(() => {
    const el = pop.current
    if (!el) return
    if (open && !el.matches(':popover-open')) {
      el.showPopover()
      place()
      // focus goes into the list (or its search box); a combobox keeps it in its own field
      if (hasSearch) searchRef.current?.focus({ preventScroll: true })
      else if (!isCombo) listRef.current?.focus({ preventScroll: true })
    } else if (!open && el.matches(':popover-open')) el.hidePopover()
  }, [open, place, hasSearch, isCombo])

  // the list changes height as it filters: place it again
  useLayoutEffect(() => {
    if (open) place()
  }, [open, place, filtered.length, canCreate, loading, selected.length])

  // while open: follow scrolling and resizing; a press outside closes it
  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node
      if (!root.current?.contains(t) && !pop.current?.contains(t)) close(false)
    }
    const unfollow = followAnchor(place)
    document.addEventListener('pointerdown', onDown)
    return () => {
      unfollow()
      document.removeEventListener('pointerdown', onDown)
    }
  }, [open, place, close])

  // the active option stays in view
  useEffect(() => {
    if (open && active) document.getElementById(optionId(active))?.scrollIntoView({ block: 'nearest' })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, active])

  // ─── validation, as in Input: shown after a submit, cleared by a pick ──────────
  const [message, setMessage] = useState<string>()
  const onInvalid = (e: FormEvent<HTMLSelectElement>) => {
    e.preventDefault()
    setMessage(e.currentTarget.validationMessage)
    if (e.currentTarget.form?.querySelector(':invalid') === e.currentTarget) triggerRef.current?.focus()
  }
  useEffect(() => {
    const form = root.current?.closest('form')
    if (!form) return
    const reset = () => {
      setMessage(undefined)
      if (!controlled) setOwn(toList(defaultValue))
    }
    form.addEventListener('reset', reset)
    return () => form.removeEventListener('reset', reset)
  }, [controlled, defaultValue])

  const shown = error ?? message
  const invalid = !!shown

  // ─── what the field shows ────────────────────────────────────────────────────
  const picked = selected.map((v) => byValue.get(v) ?? { value: v, label: v })
  const single = picked[0]
  const comboText =
    isCombo && !multi && !typing ?
      single ? textOf(single)
      : ''
    : query
  const empty = selected.length === 0
  const describedBy = messageId(autoId, { description, error: shown })

  const clear = (e: ReactMouseEvent) => {
    e.stopPropagation()
    setSelected([])
    if (isCombo) changeQuery('')
    triggerRef.current?.focus()
  }

  const toggleFromField = () => (open ? close(true) : openList())

  // ─── options, grouped ───────────────────────────────────────────────────────
  const groups: { name?: string; items: Option[] }[] = []
  for (const o of filtered) {
    const g = groups.find((x) => x.name === o.group)
    if (g) g.items.push(o)
    else groups.push({ name: o.group, items: [o] })
  }

  const renderItem = (o: Option) => {
    const isSelected = selected.includes(o.value)
    const isActive = active === o.value
    const content = (
      <>
        {multi && <Box checked={isSelected} />}
        {o.prefix && <span className={tm('flex min-h-lh shrink-0 items-center', o.destructive ? 'text-current' : 'text-foreground-muted')}>{o.prefix}</span>}
        <span className='flex min-w-0 flex-1 flex-col'>
          {renderOption ? renderOption(o, { selected: isSelected, active: isActive }) : <span className='truncate'>{o.label}</span>}
          {o.description && <span className='text-sm text-foreground-muted'>{o.description}</span>}
        </span>
        {o.suffix && <span className='flex h-lh shrink-0 items-center text-sm text-foreground-muted'>{o.suffix}</span>}
        {!multi && !isMenu && <span className='flex h-lh w-4 shrink-0 items-center justify-center'>{isSelected && <Check />}</span>}
      </>
    )
    const common = {
      'id': optionId(o.value),
      'data-active': isActive || undefined,
      'aria-disabled': o.disabled || undefined,
      'onPointerMove': () => !o.disabled && active !== o.value && setActive(o.value),
      'className': tm(option({ size, destructive: !!o.destructive })),
    }
    // a link in a menu is a real <a>, so it opens in a new tab with a middle click too
    if (isMenu && o.href && !o.disabled)
      return (
        <a key={o.value} href={o.href} role='menuitem' tabIndex={-1} {...common} onClick={() => choose(o.value)}>
          {content}
        </a>
      )
    return (
      <div key={o.value} role={isMenu ? 'menuitem' : 'option'} aria-selected={isMenu ? undefined : isSelected} {...common} onClick={() => choose(o.value)}>
        {content}
      </div>
    )
  }

  // ─── the field ──────────────────────────────────────────────────────────────
  const look = { variant, state, size, radius }
  const listRole = isMenu ? 'menu' : 'listbox'
  const shared = {
    'aria-haspopup': listRole,
    'aria-expanded': open,
    'aria-controls': listId,
    'aria-labelledby': label ? labelId : undefined,
    'aria-label': label ? undefined : ariaLabel,
    'aria-invalid': invalid || undefined,
    'aria-describedby': describedBy,
    'aria-required': (required && !isMenu) || undefined,
  } as const

  return (
    <div ref={root} data-slot='select' data-mode={mode} className={tm('flex flex-col gap-1.5', isMenu ? 'w-fit' : 'w-full', className)} {...rest}>
      {label &&
        (isCombo ?
          <Label id={labelId} htmlFor={triggerId} size={size} required={required} disabled={disabled}>
            {label}
          </Label>
          // not a <label>: clicking it focuses the field without opening the list, like a native select
        : <Label as='span' id={labelId} size={size} required={required} disabled={disabled} onClick={() => triggerRef.current?.focus()}>
            {label}
          </Label>)}

      <div
        ref={field}
        data-open={open || undefined}
        data-invalid={invalid || undefined}
        data-disabled={disabled || undefined}
        className={tm(styles(look), isCombo && multi && 'h-auto min-h-(--h) py-1')}
        // a click anywhere in a combobox puts the cursor in it
        onMouseDown={(e) => {
          if (!isCombo || e.target === triggerRef.current || (e.target as HTMLElement).closest('button')) return
          e.preventDefault()
          triggerRef.current?.focus()
          if (!open) openList()
        }}>
        {isCombo ?
          // the chips and the text wrap onto new lines together; the × and the chevron stay at the end
          <span className={tm('flex min-w-0 flex-1 items-center gap-1', multi && 'flex-wrap')}>
            {multi &&
              picked.map((o) => (
                <span key={o.value} className={CHIP}>
                  <span className='truncate'>{textOf(o)}</span>
                  <button
                    type='button'
                    tabIndex={-1}
                    aria-label={t.remove(textOf(o))}
                    disabled={disabled}
                    onClick={() => setSelected(selected.filter((v) => v !== o.value))}
                    className='-me-0.5 flex size-3.5 cursor-pointer items-center justify-center text-foreground-muted hover:text-foreground-primary'>
                    <Cross />
                  </button>
                </span>
              ))}
            <input
              ref={triggerRef}
              id={triggerId}
              type='text'
              // oxlint-disable-next-line jsx-a11y/role-has-required-aria-props -- aria-expanded and aria-controls come in `shared`
              role='combobox'
              aria-autocomplete='list'
              aria-activedescendant={open && active ? optionId(active) : undefined}
              autoComplete='off'
              disabled={disabled}
              placeholder={multi && !empty ? undefined : placeholder}
              value={comboText}
              onChange={(e) => changeQuery(e.target.value)}
              onKeyDown={onKeyDown}
              onClick={() => !open && openList()}
              className='h-6 min-w-10 flex-1 bg-transparent text-field-foreground outline-none placeholder:text-field-placeholder disabled:cursor-not-allowed'
              {...shared}
            />
          </span>
        : <button
            ref={triggerRef}
            id={triggerId}
            type='button'
            role={isMenu ? undefined : 'combobox'}
            disabled={disabled}
            onClick={toggleFromField}
            onKeyDown={onKeyDown}
            className={tm('flex h-full min-w-0 flex-1 cursor-pointer items-center gap-2 text-start outline-none disabled:cursor-not-allowed', !isMenu && 'w-0')}
            {...shared}>
            {isMenu ?
              <span className='flex items-center gap-2 font-medium text-foreground-primary'>{triggerContent ?? placeholder}</span>
            : empty ?
              <span className='truncate text-field-placeholder'>{placeholder ?? 'Select…'}</span>
            : multi ?
              <span className='flex min-w-0 items-center gap-1 overflow-hidden'>
                {picked.slice(0, 2).map((o) => (
                  <span key={o.value} className={CHIP}>
                    <span className='truncate'>{textOf(o)}</span>
                  </span>
                ))}
                {picked.length > 2 && <span className='shrink-0 text-sm text-foreground-muted'>+{picked.length - 2}</span>}
              </span>
            : <span className='flex min-w-0 items-center gap-2 text-field-foreground'>
                {single.prefix && <span className='flex shrink-0 items-center text-foreground-muted'>{single.prefix}</span>}
                <span className='truncate'>{single.label}</span>
              </span>
            }
          </button>
        }

        {clearable && !empty && !disabled && (
          <button type='button' tabIndex={-1} aria-label={t.clear} onClick={clear} className='flex shrink-0 cursor-pointer items-center text-foreground-muted transition-colors duration-120 hover:text-foreground-primary'>
            <Cross />
          </button>
        )}
        <span
          aria-hidden='true'
          className={tm('flex shrink-0 items-center text-foreground-muted', isCombo && 'cursor-pointer')}
          onMouseDown={(e) => {
            if (!isCombo) return
            e.preventDefault()
            e.stopPropagation()
            triggerRef.current?.focus()
            toggleFromField()
          }}>
          <Chevron />
        </span>
      </div>

      <FieldMessage fieldId={autoId} description={description} error={shown} />

      {/* the value for forms: one field per pick; an invisible native <select> carries `required`, so the browser's check and message are a list's */}
      {name && selected.map((v) => <input key={v} type='hidden' name={name} value={v} disabled={disabled} />)}
      {required && !isMenu && (
        <select tabIndex={-1} aria-hidden='true' required value={selected[0] ?? ''} onChange={() => {}} onInvalid={onInvalid} disabled={disabled} className='sr-only'>
          <option value='' />
          {selected[0] && <option value={selected[0]} />}
        </select>
      )}

      <div ref={pop} popover='manual' data-slot='select-popover' className={popover({ radius })} onMouseDown={(e) => e.target !== searchRef.current && e.preventDefault()}>
        {hasSearch && (
          <div className='flex shrink-0 items-center gap-2 border-b border-border px-2.5'>
            <span className='flex shrink-0 text-foreground-muted'>
              <Search />
            </span>
            <input
              ref={searchRef}
              type='text'
              role='combobox'
              aria-autocomplete='list'
              aria-expanded={open}
              aria-controls={listId}
              aria-activedescendant={active ? optionId(active) : undefined}
              aria-label={t.search}
              autoComplete='off'
              placeholder={t.searchPlaceholder}
              value={query}
              onChange={(e) => changeQuery(e.target.value)}
              onKeyDown={onKeyDown}
              className={tm(
                'w-full bg-transparent text-field-foreground outline-none placeholder:text-field-placeholder',
                size === 'lg' ? 'h-10'
                : size === 'sm' ? 'h-8 text-sm'
                : 'h-9'
              )}
            />
          </div>
        )}

        <div
          ref={listRef}
          id={listId}
          role={listRole}
          tabIndex={-1}
          aria-labelledby={label ? labelId : undefined}
          aria-label={label ? undefined : ariaLabel}
          aria-multiselectable={(!isMenu && multi) || undefined}
          aria-activedescendant={!hasSearch && !isCombo && active ? optionId(active) : undefined}
          onKeyDown={hasSearch || isCombo ? undefined : onKeyDown}
          className='min-h-0 flex-1 overflow-y-auto overscroll-contain p-1 outline-none'>
          {groups.map((g, i) => (
            <Fragment key={g.name ?? `_${i}`}>
              {/* a menu separates its groups with a line; a list names them */}
              {i > 0 && <Separator decorative={false} className='-mx-1 my-1 w-auto flex-none' />}
              {g.name ?
                <div role='group' aria-label={g.name}>
                  {!isMenu && <div className='px-2 pt-1.5 pb-1 text-sm font-medium text-foreground-muted'>{g.name}</div>}
                  {g.items.map(renderItem)}
                </div>
              : g.items.map(renderItem)}
            </Fragment>
          ))}

          {canCreate && (
            <div id={optionId(CREATE)} role='option' aria-selected={false} data-active={active === CREATE || undefined} onPointerMove={() => setActive(CREATE)} onClick={() => choose(CREATE)} className={option({ size })}>
              <span className='flex h-lh shrink-0 items-center text-foreground-muted'>
                <Plus />
              </span>
              <span className='min-w-0 flex-1 truncate'>
                Create <span className='font-medium text-foreground-primary'>“{query.trim()}”</span>
              </span>
            </div>
          )}

          {loading ?
            <div role='status' className='flex items-center justify-center gap-2 px-2 py-5 text-sm text-foreground-muted'>
              <Spinner /> Loading…
            </div>
          : !filtered.length && !canCreate && <div className='px-2 py-5 text-center text-sm text-foreground-muted'>{emptyText}</div>}
        </div>
      </div>
    </div>
  )
}
Select.displayName = 'Select'
export { Select }

//#endregion

//#region Types

/**
 * One choice in the list.
 */
export type Option = {
  /**
   * What the option stands for: the value picked, and sent with a form.
   */
  value: string
  /**
   * Text, or any element: an avatar and a name, a coloured dot….
   */
  label: ReactNode
  /**
   * Plain text for search, typing to jump and the field; defaults to `label` when that is a string.
   */
  textValue?: string
  /**
   * A muted line under the label.
   */
  description?: ReactNode
  /**
   * An icon or avatar before the label.
   */
  prefix?: ReactNode
  /**
   * Text after the label, such as a keyboard shortcut in a menu.
   */
  suffix?: ReactNode
  /**
   * Options with the same group are listed together under its name (a line between them in a menu).
   */
  group?: string
  /**
   * Shows the option dimmed, and keeps it from being picked.
   */
  disabled?: boolean
  /**
   * Menu only: a link to open.
   */
  href?: string
  /**
   * Menu only: what the item does.
   */
  onSelect?: () => void
  /**
   * Menu only: shown in the error colour, for actions like Delete.
   */
  destructive?: boolean
}

/**
 * The field's look: its variant, state, size and corners.
 */
type Look = VariantProps<typeof styles>

/**
 * The props every mode takes.
 * Without a `label` it needs an `aria-label`.
 */
type Base = Omit<ComponentProps<'div'>, 'defaultValue' | 'onChange' | 'children'> &
  Look & {
    /**
     * The choices, in order.
     */
    options: Option[]
    /**
     * A hint under the field.
     */
    description?: string
    /**
     * An error from outside; shown at once.
     */
    error?: string
    /**
     * Shown while nothing is picked; in a menu, the button's text when `trigger` is left out.
     */
    placeholder?: string
    /**
     * Shown when no option matches the search.
     */
    emptyText?: string
    /**
     * The words shown or read out by screen readers; pass the ones to change, such as a translation.
     */
    labels?: Partial<typeof LABELS>
    /**
     * Draws each option's content yourself (from a client component).
     */
    renderOption?: (option: Option, state: { selected: boolean; active: boolean }) => ReactNode
    /**
     * A search box at the top of the list (select and menu).
     */
    searchable?: boolean
    /**
     * Filters the options by what is typed; turn off when you filter on the server with `onSearchChange`.
     */
    filter?: boolean
    /**
     * What was typed in the search, for loading options from a server.
     */
    onSearchChange?: (query: string) => void
    /**
     * A spinner in the list while options load.
     */
    loading?: boolean
    /**
     * Called when the list opens (`true`) or closes (`false`).
     */
    onOpenChange?: (open: boolean) => void
    /**
     * The list's tallest height in px; it shrinks to fit the window.
     */
    maxHeight?: number
    /**
     * Dims the field and stops it from being used.
     */
    disabled?: boolean
  } & ({ label: string } | { 'label'?: undefined; 'aria-label': string })

/**
 * The props of the modes that hold a value.
 */
type Field = {
  /**
   * Sends the value with a form: one field per pick.
   */
  name?: string
  /**
   * Blocks the form's submit until something is picked, and adds a star to the label.
   */
  required?: boolean
  /**
   * A × to empty the field.
   */
  clearable?: boolean
  /**
   * Combobox only: offers to add what was typed when nothing matches.
   */
  creatable?: boolean
}

/**
 * The props, by `mode`.
 */
type Props = Base &
  (
    | (Field & {
        /**
         * A field that opens a list (the default), or a text field that filters it.
         */
        mode?: 'select' | 'combobox'
        /**
         * One pick, or any number of them.
         */
        multiple?: false
        /**
         * The value, controlled.
         */
        value?: string | null
        /**
         * The value to start with, uncontrolled.
         */
        defaultValue?: string | null
        /**
         * Called with the new value on every pick.
         */
        onValueChange?: (value: string | null) => void
      })
    | (Field & {
        /**
         * A field that opens a list (the default), or a text field that filters it.
         */
        mode?: 'select' | 'combobox'
        /**
         * Any number of picks, shown as chips.
         */
        multiple: true
        /**
         * The value, controlled.
         */
        value?: string[]
        /**
         * The value to start with, uncontrolled.
         */
        defaultValue?: string[]
        /**
         * Called with the new value on every pick.
         */
        onValueChange?: (value: string[]) => void
      })
    | {
        /**
         * A button with a list of actions or links; it holds no value.
         */
        mode: 'menu'
        /**
         * The button's content: text, an icon, or both.
         */
        trigger?: ReactNode
        /**
         * Called with the chosen item's value, after its own `onSelect`.
         */
        onValueChange?: (value: string) => void
      }
  )

/**
 * Every prop of every mode, as optional: what the body reads.
 */
type AllProps = Omit<Base, 'label' | 'aria-label'> &
  Field & {
    /**
     * Which of the three jobs it does.
     */
    'mode'?: 'select' | 'combobox' | 'menu'
    /**
     * One pick, or any number of them.
     */
    'multiple'?: boolean
    /**
     * The name shown above the field.
     */
    'label'?: string
    /**
     * The name for screen readers, when no `label` is shown.
     */
    'aria-label'?: string
    /**
     * The value, controlled.
     */
    'value'?: string | string[] | null
    /**
     * The value to start with, uncontrolled.
     */
    'defaultValue'?: string | string[] | null
    /**
     * Called with the new value on every pick.
     */
    'onValueChange'?: (value: never) => void
    /**
     * The menu button's content.
     */
    'trigger'?: ReactNode
  }

//#endregion

//#region Constants

/**
 * The words read out by screen readers, in English.
 * Pass `labels` to translate them.
 */
const LABELS = {
  /**
   * The × that empties the field.
   */
  clear: 'Clear',
  /**
   * The search box's name.
   */
  search: 'Search',
  /**
   * The search box's placeholder.
   */
  searchPlaceholder: 'Search…',
  /**
   * A chip's × in a multiple select: "Remove Lisbon".
   */
  remove: (option: string) => `Remove ${option}`,
}

/**
 * The space between the field and the list, in px.
 */
const GAP = 4

/**
 * One pick of a multiple select, inside the field.
 */
const CHIP = 'flex h-5 min-w-0 max-w-40 shrink-0 items-center gap-1 rounded-xs border border-border bg-surface-secondary px-1.5 text-sm text-foreground-primary'

//#endregion

//#region Styles

/**
 * The field.
 * The same look, sizes and focus as Input.
 */
const styles = cva(
  [
    'relative flex w-full items-center gap-2 border [&_svg]:shrink-0',
    'transition-[background-color,border-color,box-shadow] duration-120 hover:duration-150',
    // focus (or an open list): the border takes the state colour and a soft 3px ring grows around it
    'has-focus-visible:ring-3 data-open:ring-3',
    'data-invalid:border-error data-invalid:ring-error/20 data-invalid:has-focus-visible:border-error',
    'data-disabled:cursor-not-allowed data-disabled:opacity-60',
  ],
  {
    variants: {
      variant: {
        outline: 'bg-field-background shadow-xs',
        filled: 'bg-surface-secondary hover:bg-field-hover has-focus-visible:bg-field-focus data-open:bg-field-focus',
        // no frame until hovered: for menus in toolbars
        ghost: 'border-transparent bg-transparent hover:bg-surface-secondary data-open:bg-surface-secondary',
      },
      state: { default: null, brand: null, error: null, success: null, warning: null, info: null },
      size: {
        sm: 'h-7 px-2 text-sm [--h:--spacing(7)] [&_svg]:size-3.5',
        md: 'h-8 px-2.5 text-base [--h:--spacing(8)] [&_svg]:size-4',
        lg: 'h-9 px-3 text-base [--h:--spacing(9)] [&_svg]:size-4.5',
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
      { variant: 'outline', state: ['default', 'brand'], class: 'border-separator-tertiary hover:not-data-invalid:not-has-focus-visible:not-data-open:border-foreground-muted' },
      { variant: 'filled', state: ['default', 'brand'], class: 'border-transparent' },
      // ─── state: default (dark in light mode, light in dark mode) ──────────────
      { variant: ['outline', 'filled'], state: 'default', class: 'has-focus-visible:border-eclipse data-open:border-eclipse ring-eclipse/15 dark:has-focus-visible:border-snow dark:data-open:border-snow dark:ring-snow/20' },
      { variant: 'ghost', class: 'ring-eclipse/15 dark:ring-snow/20' },
      // ─── state: brand ─────────────────────────────────────────────────────────
      { variant: ['outline', 'filled'], state: 'brand', class: 'has-focus-visible:border-brand data-open:border-brand ring-brand/20' },
      // ─── states that also colour the resting border ───────────────────────────
      { variant: ['outline', 'filled'], state: 'error', class: 'border-error ring-error/20' },
      { variant: ['outline', 'filled'], state: 'success', class: 'border-success ring-success/20' },
      { variant: ['outline', 'filled'], state: 'warning', class: 'border-warning ring-warning/20' },
      { variant: ['outline', 'filled'], state: 'info', class: 'border-info ring-info/20' },
    ],
    defaultVariants: { variant: 'outline', state: 'default', size: 'md', radius: 'sm' },
  }
)

/**
 * The list's frame, in the top layer.
 */
const popover = cva(
  [
    'fixed inset-auto m-0 flex-col overflow-hidden border border-border bg-surface p-0 text-foreground-primary shadow-lg open:flex',
    // in: a 4px slide toward its place and a fade, 150ms; out: a fade, 100ms
    'opacity-100 transition-[opacity,translate,display,overlay] transition-discrete duration-100 open:duration-150',
    'starting:open:opacity-0 starting:open:data-[side=bottom]:-translate-y-1 starting:open:data-[side=top]:translate-y-1 not-open:opacity-0',
    'motion-reduce:transition-none',
  ],
  {
    variants: {
      // one step rounder than the options inside it
      radius: { none: 'rounded-none', sm: 'rounded-md', md: 'rounded-lg', lg: 'rounded-xl', rounded: 'rounded-xl' },
    },
    defaultVariants: { radius: 'sm' },
  }
)

/**
 * One row of the list.
 */
const option = cva(
  [
    'flex w-full cursor-pointer items-start gap-2 text-start text-foreground-primary outline-none select-none',
    // the active option (pointer or keyboard) is tinted; there is one at a time
    'data-active:bg-surface-secondary',
    'aria-disabled:cursor-not-allowed aria-disabled:opacity-50',
  ],
  {
    variants: {
      size: {
        sm: 'px-2 py-1 text-sm [&_svg]:size-3.5',
        md: 'px-2 py-1.5 text-base [&_svg]:size-4',
        lg: 'px-2.5 py-2 text-base [&_svg]:size-4.5',
      },
      destructive: { true: 'text-error-alt-foreground data-active:bg-error-alt', false: null },
    },
    defaultVariants: { size: 'md', destructive: false },
  }
)

//#endregion

//#region Helpers

/**
 * Puts one value, several or none into a list.
 *
 * @param v The value or values handed in.
 * @returns The values; an empty list for `null` or `undefined`.
 */
const toList = (v: string | string[] | null | undefined): string[] =>
  v == null ? []
  : Array.isArray(v) ? v
  : [v]

/**
 * Finds an option's plain text, for search, typing to jump and the field.
 *
 * @param o The option.
 * @returns Its `textValue`, else its `label` when that is a string, else its `value`.
 */
const textOf = (o: Option) => o.textValue ?? (typeof o.label === 'string' ? o.label : o.value)

/**
 * The frame every icon here is drawn in.
 *
 * @param props The icon's paths as `children`, and extra classes.
 * @returns The icon.
 */
const Icon = ({ children, className }: { children: ReactNode; className?: string }) => (
  <svg viewBox='0 0 16 16' fill='none' stroke='currentColor' strokeWidth='1.5' strokeLinecap='round' strokeLinejoin='round' aria-hidden='true' className={tm('size-4', className)}>
    {children}
  </svg>
)

/**
 * The arrow at the field's end.
 * It turns over while the list is open.
 *
 * @returns The icon.
 */
const Chevron = () => (
  <Icon className='in-data-open:rotate-180 motion-safe:transition-transform motion-safe:duration-150'>
    <path d='m4 6 4 4 4-4' />
  </Icon>
)

/**
 * The tick after the picked option.
 *
 * @returns The icon.
 */
const Check = () => (
  <Icon>
    <path d='M3.5 8.5 6.5 11.5 12.5 4.75' />
  </Icon>
)

/**
 * The × that clears the field or removes a chip.
 *
 * @returns The icon.
 */
const Cross = () => (
  <Icon className='size-3.5'>
    <path d='m4.5 4.5 7 7m0-7-7 7' />
  </Icon>
)

/**
 * The + before "Create".
 *
 * @returns The icon.
 */
const Plus = () => (
  <Icon>
    <path d='M8 3.5v9M3.5 8h9' />
  </Icon>
)

/**
 * The magnifier in the list's search box.
 *
 * @returns The icon.
 */
const Search = () => (
  <Icon>
    <circle cx='7' cy='7' r='4.5' />
    <path d='m10.5 10.5 3 3' />
  </Icon>
)

/**
 * The spinner shown while options load.
 *
 * @returns The icon.
 */
const Spinner = () => (
  <svg className='size-4 animate-spin' viewBox='0 0 24 24' fill='none' aria-hidden='true'>
    <circle cx='12' cy='12' r='9' stroke='currentColor' strokeWidth='3' opacity='.25' />
    <path d='M21 12a9 9 0 0 0-9-9' stroke='currentColor' strokeWidth='3' strokeLinecap='round' />
  </svg>
)

/**
 * A multiple list's checkbox, drawn like Checkbox.
 *
 * @param props Whether the option is picked: `true` draws the tick, `false` an empty box.
 * @returns The box.
 */
const Box = ({ checked }: { checked: boolean }) => (
  <span className='flex h-lh shrink-0 items-center'>
    <span className={tm('flex size-4 items-center justify-center border transition-colors duration-120', checked ? 'border-eclipse bg-eclipse text-snow dark:border-snow dark:bg-snow dark:text-eclipse' : 'border-separator-tertiary bg-surface')}>
      {checked && (
        <svg viewBox='0 0 16 16' fill='none' stroke='currentColor' strokeWidth='2' strokeLinecap='round' strokeLinejoin='round' aria-hidden='true' className='size-full'>
          <path d='M3.5 8.5 6.5 11.5 12.5 4.75' />
        </svg>
      )}
    </span>
  </span>
)

//#endregion
