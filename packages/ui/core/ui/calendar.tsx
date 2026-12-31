'use client'

import { type ComponentProps, type FC, type KeyboardEvent, type ReactNode, useEffect, useId, useMemo, useRef, useState } from 'react'
import { useLocale, useRadius, useSize } from '../utils/theme'
import { tm, cva, type VariantProps } from '../utils/tw-merge'

//#region Component

/**
 * // core/ui/calendar.tsx
 * Figma source: → Calendar;
 *
 * A calendar on the page, without a field: for booking a stay, choosing delivery days, or showing which days have events.
 * For a date typed in a form field, use `DatePicker`, which opens this calendar under the field.
 *
 * `mode` sets what it picks: one day (`single`), an interval (`range`), or any number of days (`multiple`).
 * Values are ISO dates ('2026-12-31'), so they pass from a server component and send as is with a form (`name`).
 * Days can be closed with `min`, `max`, `disabledDates` and `disabledWeekdays`; a range can't run over a closed date.
 * The month's title opens its year's months, and the year opens twelve years, to jump far without paging.
 *
 * It follows the ARIA grid pattern: the arrow keys move a day or a week, Page Up and Page Down a month (with Shift, a year),
 * Home and End the week, Enter and Space pick.
 *
 * @param props The mode, its value, the days that can be picked, and the look.
 * @returns The calendar.
 */
const Calendar: FC<Props> = (props) => {
  const {
    mode = 'single',
    value,
    defaultValue,
    onValueChange,
    min,
    max,
    disabledDates,
    disabledWeekdays,
    marked,
    markedLabel = 'has events',
    maxSelected,
    months: count,
    defaultMonth,
    defaultFocused,
    onMonthChange,
    locale: localeProp,
    labels: labelsProp,
    weekStartsOn,
    name,
    variant,
    state,
    size: sizeProp,
    radius: radiusProp,
    disabled = false,
    readOnly = false,
    status = true,
    className,
    children,
    ...rest
  } = props as Props & { value?: Value; defaultValue?: Value; onValueChange?: (v: Value) => void }
  const size = useSize(sizeProp)
  const locale = useLocale(localeProp)
  const radius = useRadius(radiusProp)

  const id = useId()
  const fmt = useMemo(() => formats(locale), [locale])
  const t = { ...LABELS, ...labelsProp }
  const firstDay = weekStartsOn ?? fmt.weekStart
  const months = count ?? (mode === 'range' ? 2 : 1)
  const part = PARTS[size ?? 'md']
  const titleId = (k: number) => `${id}-title-${k}`

  // ─── the value: one day, a range, or a list ─────────────────────────────────
  const controlled = value !== undefined
  const [own, setOwn] = useState<Value>(() => defaultValue ?? emptyOf(mode))
  const current = controlled ? value : own
  const set = (next: Value) => {
    if (!controlled) setOwn(next)
    onValueChange?.(next)
  }
  const single = mode === 'single' ? ((current as string | null) ?? null) : null
  const range = mode === 'range' ? ((current as DateRange | null) ?? { start: null, end: null }) : null
  const list = mode === 'multiple' ? ((current as string[] | null) ?? []) : []
  const picked =
    mode === 'single' ? [single].filter((d): d is string => !!d)
    : mode === 'range' ? [range!.start, range!.end].filter((d): d is string => !!d)
    : list

  // a form reset puts back `defaultValue`
  const grid = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const form = grid.current?.closest('form')
    if (!form || controlled) return
    const onReset = () => setOwn(defaultValue ?? emptyOf(mode))
    form.addEventListener('reset', onReset)
    return () => form.removeEventListener('reset', onReset)
  }, [controlled, defaultValue, mode])

  // ─── closed days ────────────────────────────────────────────────────────────
  const closed = useMemo(() => new Set(disabledDates ?? []), [disabledDates])
  const marks = useMemo(() => new Set(marked ?? []), [marked])
  const minDate = min?.slice(0, 10)
  const maxDate = max?.slice(0, 10)
  // a range's end can't reach past the first closed date after its start, so no stay runs over a booked night
  const wall = range?.start && !range.end ? [...closed].filter((d) => d > range.start!).sort()[0] : undefined
  const full = mode === 'multiple' && !!maxSelected && list.length >= maxSelected
  const dayOk = (iso: string) =>
    (!minDate || iso >= minDate) &&
    (!maxDate || iso <= maxDate) &&
    !closed.has(iso) &&
    !disabledWeekdays?.includes(weekday(iso)) &&
    !(wall && iso >= wall) &&
    // at `maxSelected`, only the days already picked can be clicked (to clear them)
    !(full && !list.includes(iso))

  // ─── what's shown, and where the keyboard is ─────────────────────────────────
  const [view, setView] = useState(() => monthOf(clampISO(defaultFocused ?? picked[0] ?? defaultMonth ?? todayISO(), minDate, maxDate)))
  // the day Tab lands on: `defaultFocused`, the first picked, else the 1st of the month until the browser says what today is
  const [focused, setFocused] = useState(() => clampISO(defaultFocused ?? picked[0] ?? view, minDate, maxDate))
  const [today, setToday] = useState('')
  // today comes from the browser after it mounts, so the server's day (another time zone) never shows
  useEffect(() => {
    const now = todayISO()
    setToday(now)
    if (!defaultFocused && !picked.length && monthOf(now) === view && dayOk(now)) setFocused(now)
    // once, on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const [direction, setDirection] = useState(0)
  // the day a range's band reaches while its end is being picked
  const [hovered, setHovered] = useState<string | null>(() => (range?.start && !range.end && defaultFocused ? defaultFocused : null))
  // the days, a year's months, or twelve years
  const [level, setLevel] = useState<'days' | 'months' | 'years'>('days')
  const [panelYear, setPanelYear] = useState(0)
  const [panelFocus, setPanelFocus] = useState(0)

  // focus moves only after a key or a click inside, never on load
  const focusTarget = useRef<'day' | 'cell' | null>(null)
  const [focusTick, setFocusTick] = useState(0)
  const focusNext = (target: 'day' | 'cell') => {
    focusTarget.current = target
    setFocusTick((n) => n + 1)
  }
  useEffect(() => {
    const target = focusTarget.current
    if (!target) return
    focusTarget.current = null
    grid.current?.querySelector<HTMLElement>(target === 'day' ? `[data-date="${focused}"]` : '[data-cell][tabindex="0"]')?.focus({ preventScroll: true })
  }, [focusTick, focused, level, panelYear, panelFocus])

  const showMonth = (next: string) => {
    if (next === view) return
    setDirection(Math.sign(next.localeCompare(view)))
    setView(next)
    onMonthChange?.(next)
  }

  // the months shown move only when the keyboard's day leaves them
  const go = (to: string) => {
    const m = monthOf(to)
    const last = addMonths(view, months - 1)
    showMonth(
      m < view ? m
      : m > last ? addMonths(m, -(months - 1))
      : view
    )
    setFocused(to)
    focusNext('day')
  }

  // the month arrows: the view and the keyboard's day move together
  const shift = (by: number) => {
    showMonth(addMonths(view, by))
    setFocused(clampISO(addMonths(focused, by), minDate, maxDate))
  }

  const chooseDay = (iso: string) => {
    if (disabled || readOnly || !dayOk(iso)) return
    setFocused(iso)
    if (mode === 'single') return set(iso === single ? null : iso)
    if (mode === 'multiple') return set(list.includes(iso) ? list.filter((d) => d !== iso) : [...list, iso].sort())
    // a range: the start, then the end; a day before the start, or a click once both are in, starts again
    const { start, end } = range!
    setHovered(null)
    if (!start || end || iso < start) return set({ start: iso, end: null })
    set({ start, end: iso })
  }

  const handleGridKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const rtl = getComputedStyle(e.currentTarget).direction === 'rtl'
    const offset = (weekday(focused) - firstDay + 7) % 7
    const steps: Record<string, number> = { ArrowLeft: rtl ? 1 : -1, ArrowRight: rtl ? -1 : 1, ArrowUp: -7, ArrowDown: 7, Home: -offset, End: 6 - offset }
    let next: string
    if (e.key in steps) next = addDays(focused, steps[e.key])
    else if (e.key === 'PageUp' || e.key === 'PageDown') next = addMonths(focused, (e.key === 'PageUp' ? -1 : 1) * (e.shiftKey ? 12 : 1))
    else if (e.key === 'Enter' || e.key === ' ') {
      // on the month arrows and the title, the key presses the button itself
      if (!(e.target as Element).closest('[data-date]')) return
      e.preventDefault()
      return chooseDay(focused)
    } else return
    e.preventDefault()
    next = clampISO(next, minDate, maxDate)
    if (range?.start && !range.end) setHovered(next)
    go(next)
  }

  // ─── months and years ───────────────────────────────────────────────────────
  const monthOk = (y: number, m: number) => {
    const start = `${y}-${pad(m + 1)}-01`
    return (!minDate || addDays(addMonths(start, 1), -1) >= minDate) && (!maxDate || start <= maxDate)
  }
  const yearOk = (y: number) => (!minDate || `${y}-12-31` >= minDate) && (!maxDate || `${y}-01-01` <= maxDate)
  const minYear = minDate ? yearOf(minDate) : -Infinity
  const maxYear = maxDate ? yearOf(maxDate) : Infinity

  const openMonths = (month: string) => {
    setPanelYear(yearOf(month))
    setPanelFocus(Number(month.slice(5, 7)) - 1)
    setLevel('months')
    focusNext('cell')
  }
  const backToDays = () => {
    setLevel('days')
    focusNext('day')
  }
  const chooseMonth = (m: number) => {
    if (!monthOk(panelYear, m)) return
    const start = `${panelYear}-${pad(m + 1)}-01`
    const length = Number(addDays(addMonths(start, 1), -1).slice(8))
    showMonth(start)
    setFocused(clampISO(`${start.slice(0, 8)}${pad(Math.min(Number(focused.slice(8)), length))}`, minDate, maxDate))
    backToDays()
  }
  const chooseYear = (y: number) => {
    if (!yearOk(y)) return
    setPanelYear(y)
    setPanelFocus(Number(view.slice(5, 7)) - 1)
    setLevel('months')
    focusNext('cell')
  }

  const handlePanelKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      return backToDays()
    }
    const rtl = getComputedStyle(e.currentTarget).direction === 'rtl'
    const steps: Record<string, number> = { ArrowLeft: rtl ? 1 : -1, ArrowRight: rtl ? -1 : 1, ArrowUp: -3, ArrowDown: 3 }
    if (e.key === 'Enter' || e.key === ' ') {
      // on the arrows and the year's title, the key presses the button itself
      if (!(e.target as Element).closest('[data-cell]')) return
      e.preventDefault()
      return level === 'months' ? chooseMonth(panelFocus) : chooseYear(panelFocus)
    }
    if (level === 'months') {
      // past December runs on into the next year
      let at = panelYear * 12 + panelFocus
      if (e.key in steps) at += steps[e.key]
      else if (e.key === 'Home') at = panelYear * 12
      else if (e.key === 'End') at = panelYear * 12 + 11
      else if (e.key === 'PageUp' || e.key === 'PageDown') at += (e.key === 'PageUp' ? -12 : 12) * (e.shiftKey ? 10 : 1)
      else return
      e.preventDefault()
      setPanelYear(Math.floor(at / 12))
      setPanelFocus(((at % 12) + 12) % 12)
    } else {
      const page = pageOf(panelFocus)
      let y = panelFocus
      if (e.key in steps) y += steps[e.key]
      else if (e.key === 'Home') y = page
      else if (e.key === 'End') y = page + 11
      else if (e.key === 'PageUp' || e.key === 'PageDown') y += e.key === 'PageUp' ? -12 : 12
      else return
      e.preventDefault()
      setPanelFocus(y)
    }
    focusNext('cell')
  }

  // ─── a range's end: the one picked, or the day under the pointer (or the keyboard) while it's being picked ────
  const tail =
    !range ? null
    : range.start && !range.end ?
      hovered && hovered >= range.start && dayOk(hovered) ?
        hovered
      : range.start
    : range.end
  const shown = Array.from({ length: months }, (_, k) => addMonths(view, k))
  const sent =
    mode === 'single' ? [single ?? '']
    : mode === 'range' ? [range!.start ?? '', range!.end ?? '']
    : list

  return (
    <div ref={grid} data-slot='calendar' data-disabled={disabled || undefined} role='group' aria-label={rest['aria-label'] ?? (mode === 'range' ? t.chooseDates : t.calendar)} className={tm(frame({ variant, size, radius }), className)} {...rest}>
      <div className='relative'>
        <div
          onKeyDown={handleGridKeyDown}
          onPointerLeave={() => setHovered(null)}
          // the months and years lie over the days, which keep the calendar's size
          inert={level !== 'days' || disabled}
          className={tm('flex flex-col', months > 1 && 'gap-4 sm:flex-row', level !== 'days' && 'invisible')}>
          {shown.map((month, k) => {
            const weeks = weeksOf(month, firstDay)
            return (
              <div key={k} className='flex flex-col'>
                <div className='flex items-center justify-between gap-2 pb-2'>
                  {/* the arrows sit on the outer edges: ‹ on the first month, › on the last */}
                  {k === 0 ?
                    <button type='button' aria-label={t.previousMonth} disabled={!!minDate && addMonths(view, -1) < monthOf(minDate)} onClick={() => shift(-1)} className={tm(NAV, part.nav, corner({ radius }))}>
                      <ChevronIcon flip />
                    </button>
                  : <span aria-hidden='true' className={part.nav} />}
                  <button type='button' aria-label={t.chooseMonth(fmt.title(month))} onClick={() => openMonths(month)} className={tm(TITLE_BUTTON, part.navHeight, part.title, corner({ radius }))}>
                    <span id={titleId(k)} aria-live='polite' className='first-letter:uppercase'>
                      {fmt.title(month)}
                    </span>
                    <span className='rotate-90 opacity-60 [&_svg]:size-3'>
                      <ChevronIcon />
                    </span>
                  </button>
                  {k === months - 1 ?
                    <button type='button' aria-label={t.nextMonth} disabled={!!maxDate && addMonths(view, months) > monthOf(maxDate)} onClick={() => shift(1)} className={tm(NAV, part.nav, corner({ radius }))}>
                      <ChevronIcon />
                    </button>
                  : <span aria-hidden='true' className={part.nav} />}
                </div>

                <div role='grid' aria-labelledby={titleId(k)} aria-multiselectable={mode !== 'single' || undefined} aria-readonly={readOnly || undefined} className='flex flex-col gap-0.5'>
                  <div role='row' className='grid grid-cols-7 gap-0.5'>
                    {weeks[0].map((d) => (
                      <div key={d} role='columnheader' aria-label={fmt.weekdayLong(d)} className={tm('flex items-center justify-center text-foreground-muted', part.weekday)}>
                        {fmt.weekdayShort(d)}
                      </div>
                    ))}
                  </div>

                  {/* the key remounts the weeks with each move, so they slide in from the side the months came from */}
                  <div
                    key={month}
                    role='rowgroup'
                    className={tm(
                      'flex flex-col gap-0.5 motion-safe:transition-[opacity,translate] motion-safe:duration-200 motion-safe:ease-out',
                      direction > 0 && 'motion-safe:starting:translate-x-2 motion-safe:starting:opacity-0',
                      direction < 0 && 'motion-safe:starting:-translate-x-2 motion-safe:starting:opacity-0'
                    )}>
                    {weeks.map((week) => (
                      // a range's band runs on unbroken: no gap between its days
                      <div key={week[0]} role='row' className={tm('grid grid-cols-7', range ? 'gap-x-0' : 'gap-0.5')}>
                        {week.map((d) => {
                          const outside = monthOf(d) !== month
                          // several months side by side: the days around each are left out, so no day shows twice
                          if (outside && months > 1) return <div key={d} role='gridcell' />
                          const ends =
                            range ? d === range.start || d === tail
                            : mode === 'single' ? d === single
                            : list.includes(d)
                          const band = !!(range?.start && tail && d > range.start && d < tail)
                          const joined = !!(range?.start && tail && tail > range.start)
                          const isMarked = marks.has(d)
                          return (
                            <div key={d} role='gridcell' aria-selected={range ? d === range.start || d === range.end || band : ends}>
                              <button
                                type='button'
                                data-date={d}
                                data-outside={outside || undefined}
                                data-selected={ends || undefined}
                                data-in-range={band || undefined}
                                data-marked={isMarked || undefined}
                                tabIndex={d === focused ? 0 : -1}
                                aria-label={fmt.full(d) + (isMarked ? `, ${markedLabel}` : '')}
                                aria-current={d === today ? 'date' : undefined}
                                aria-disabled={!dayOk(d) || undefined}
                                onClick={() => chooseDay(d)}
                                onFocus={() => d !== focused && setFocused(d)}
                                onPointerEnter={() => range?.start && !range.end && setHovered(d)}
                                className={tm(
                                  day({ state, size, radius }),
                                  // the band's ends join it: square on the inside
                                  joined && band && 'rounded-none',
                                  joined && d === range?.start && 'rounded-e-none',
                                  joined && d === tail && 'rounded-s-none'
                                )}>
                                {Number(d.slice(8))}
                              </button>
                            </div>
                          )
                        })}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )
          })}
        </div>

        {level !== 'days' && (
          <div onKeyDown={handlePanelKeyDown} className='absolute inset-0 flex flex-col'>
            <div className='flex items-center justify-between gap-2 pb-2'>
              <button
                type='button'
                aria-label={level === 'months' ? t.previousYear : t.previousYears}
                disabled={level === 'months' ? panelYear - 1 < minYear : pageOf(panelFocus) - 1 < minYear}
                onClick={() => (level === 'months' ? setPanelYear(panelYear - 1) : setPanelFocus(panelFocus - 12))}
                className={tm(NAV, part.nav, corner({ radius }))}>
                <ChevronIcon flip />
              </button>
              {level === 'months' ?
                <button
                  type='button'
                  aria-label={t.chooseYear(panelYear)}
                  onClick={() => {
                    setPanelFocus(panelYear)
                    setLevel('years')
                    focusNext('cell')
                  }}
                  className={tm(TITLE_BUTTON, part.navHeight, part.title, corner({ radius }))}>
                  <span aria-live='polite'>{fmt.year(panelYear)}</span>
                  <span className='rotate-90 opacity-60 [&_svg]:size-3'>
                    <ChevronIcon />
                  </span>
                </button>
              : <span aria-live='polite' className={tm('flex items-center font-medium text-foreground-primary tabular-nums', part.navHeight, part.title)}>
                  {fmt.year(pageOf(panelFocus))} – {fmt.year(pageOf(panelFocus) + 11)}
                </span>
              }
              <button
                type='button'
                aria-label={level === 'months' ? t.nextYear : t.nextYears}
                disabled={level === 'months' ? panelYear + 1 > maxYear : pageOf(panelFocus) + 12 > maxYear}
                onClick={() => (level === 'months' ? setPanelYear(panelYear + 1) : setPanelFocus(panelFocus + 12))}
                className={tm(NAV, part.nav, corner({ radius }))}>
                <ChevronIcon />
              </button>
            </div>

            <div role='grid' aria-label={level === 'months' ? `Months, ${panelYear}` : 'Years'} className='grid flex-1 grid-rows-4 gap-1'>
              {[0, 1, 2, 3].map((r) => (
                <div key={r} role='row' className='grid grid-cols-3 gap-1'>
                  {[0, 1, 2].map((c) => {
                    const i = r * 3 + c
                    if (level === 'months') {
                      const iso = `${panelYear}-${pad(i + 1)}-01`
                      const isPicked = picked.some((d) => monthOf(d) === iso)
                      return (
                        <div key={i} role='gridcell' aria-selected={isPicked} className='flex items-center'>
                          <button
                            type='button'
                            data-cell
                            data-selected={isPicked || undefined}
                            tabIndex={i === panelFocus ? 0 : -1}
                            aria-label={fmt.title(iso)}
                            aria-current={!!today && monthOf(today) === iso ? 'date' : undefined}
                            aria-disabled={!monthOk(panelYear, i) || undefined}
                            onClick={() => chooseMonth(i)}
                            onFocus={() => i !== panelFocus && setPanelFocus(i)}
                            className={pick({ state, size, radius })}>
                            {fmt.monthShort(iso)}
                          </button>
                        </div>
                      )
                    }
                    const y = pageOf(panelFocus) + i
                    const isPicked = picked.some((d) => yearOf(d) === y)
                    return (
                      <div key={i} role='gridcell' aria-selected={isPicked} className='flex items-center'>
                        <button
                          type='button'
                          data-cell
                          data-selected={isPicked || undefined}
                          tabIndex={y === panelFocus ? 0 : -1}
                          aria-current={!!today && yearOf(today) === y ? 'date' : undefined}
                          aria-disabled={!yearOk(y) || undefined}
                          onClick={() => chooseYear(y)}
                          onFocus={() => y !== panelFocus && setPanelFocus(y)}
                          className={pick({ state, size, radius })}>
                          {fmt.year(y)}
                        </button>
                      </div>
                    )
                  })}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* a range says what the next pick does, where the eyes are (and reads it out) */}
      {mode === 'range' && status && !readOnly && !children && (
        <p aria-live='polite' className={tm('mt-2 border-t border-border pt-2 text-foreground-muted', part.status)}>
          {range!.start && !range!.end ? t.pickEnd : t.pickStart}
        </p>
      )}
      {children && <div className={tm('mt-2 border-t border-border pt-2 text-foreground-muted', part.status)}>{children}</div>}

      {/* a range sends its two ends, start then end; multiple sends one value per day, all under the same name */}
      {name && sent.map((v, i) => <input key={i} type='hidden' name={name} value={v} disabled={disabled} />)}
    </div>
  )
}
Calendar.displayName = 'Calendar'

export { Calendar }

//#endregion

//#region Types

/**
 * A range's two ends, as ISO dates.
 * Either is `null` until it's picked.
 */
export type DateRange = {
  /**
   * The first day.
   */
  start: string | null
  /**
   * The last day.
   */
  end: string | null
}

/**
 * What the calendar holds, in any mode.
 * One day (or `null`), a range, or a list of days.
 */
type Value = string | null | DateRange | string[]

/**
 * The props every mode takes.
 */
type Common = Omit<ComponentProps<'div'>, 'defaultValue' | 'onChange'> &
  VariantProps<typeof frame> &
  Pick<VariantProps<typeof day>, 'state'> & {
    /**
     * The earliest day that can be picked, as an ISO date.
     */
    min?: string
    /**
     * The latest day that can be picked, as an ISO date.
     */
    max?: string
    /**
     * Days that can't be picked, such as holidays or booked nights.
     * A range can't run over one.
     */
    disabledDates?: string[]
    /**
     * Weekdays that can't be picked.
     * `0` is Sunday, `6` Saturday.
     */
    disabledWeekdays?: number[]
    /**
     * Days with a dot, such as days with events.
     */
    marked?: string[]
    /**
     * What a marked day adds to its name for screen readers.
     * With `has events`: "December 31, 2026, has events".
     */
    markedLabel?: string
    /**
     * Months side by side.
     * `1` by default, or `2` for a range.
     */
    months?: number
    /**
     * The first month shown when nothing is picked.
     * Today's month by default.
     */
    defaultMonth?: string
    /**
     * The day the keyboard starts on, whose month shows first.
     * The first picked day by default, else today. While a range's end is being picked, the band starts out reaching it.
     */
    defaultFocused?: string
    /**
     * Called with the first month shown (`2026-12-01`) when it changes.
     */
    onMonthChange?: (month: string) => void
    /**
     * A BCP 47 locale for the calendar's words and its first weekday.
     * The theme's by default, which is `en-US` without one.
     */
    locale?: string
    /**
     * The words it shows and reads out.
     * Pass the ones to change, such as a translation.
     */
    labels?: Partial<typeof LABELS>
    /**
     * The first day of the week, `0` for Sunday.
     * The locale's by default.
     */
    weekStartsOn?: number
    /**
     * Sends the picked days with a form, as ISO dates.
     */
    name?: string
    /**
     * Dims the calendar, and nothing in it can be clicked.
     */
    disabled?: boolean
    /**
     * Shows the picked days, but they can't be changed.
     * The months can still be browsed.
     */
    readOnly?: boolean
    /**
     * Whether a range has a line under its days that says what the next pick does.
     * `true` by default; `false` leaves it out, for a panel with a line of its own.
     */
    status?: boolean
    /**
     * A footer under the days, such as a summary of what's picked.
     */
    children?: ReactNode
  }

/**
 * The calendar's props: the common ones, and the value in its mode's shape.
 */
type Props = Common &
  (
    | {
        /**
         * One day.
         */
        mode?: 'single'
        /**
         * The picked day, controlled, or `null` for none.
         */
        value?: string | null
        /**
         * The day picked at first, uncontrolled.
         */
        defaultValue?: string | null
        /**
         * Called with the new day, or `null` when the picked day is clicked again.
         */
        onValueChange?: (value: string | null) => void
        /**
         * For `multiple` only.
         */
        maxSelected?: never
      }
    | {
        /**
         * An interval: the start, then the end.
         */
        mode: 'range'
        /**
         * The interval, controlled.
         */
        value?: DateRange
        /**
         * The interval picked at first, uncontrolled.
         */
        defaultValue?: DateRange
        /**
         * Called on every pick.
         * After the start, `end` is `null` until it's picked too.
         */
        onValueChange?: (value: DateRange) => void
        /**
         * For `multiple` only.
         */
        maxSelected?: never
      }
    | {
        /**
         * Any number of days, each picked or cleared on its own.
         */
        mode: 'multiple'
        /**
         * The picked days, controlled.
         */
        value?: string[]
        /**
         * The days picked at first, uncontrolled.
         */
        defaultValue?: string[]
        /**
         * Called with every picked day, in order.
         */
        onValueChange?: (value: string[]) => void
        /**
         * At most this many days.
         * Once reached, only the picked ones can be clicked.
         */
        maxSelected?: number
      }
  )

//#endregion

//#region Constants

/**
 * The words it shows and reads out, in English.
 * Pass `labels` to translate them.
 */
const LABELS = {
  /**
   * The calendar's name, without an `aria-label`.
   */
  calendar: 'Calendar',
  /**
   * A range calendar's name, without an `aria-label`.
   */
  chooseDates: 'Choose dates',
  /**
   * Shown under a range's days while the next pick is its start.
   */
  pickStart: 'Pick the start date',
  /**
   * Shown under a range's days while the next pick is its end.
   */
  pickEnd: 'Pick the end date',
  /**
   * The arrow before the first month.
   */
  previousMonth: 'Previous month',
  /**
   * The arrow after the last month.
   */
  nextMonth: 'Next month',
  /**
   * The arrow before a year's months.
   */
  previousYear: 'Previous year',
  /**
   * The arrow after a year's months.
   */
  nextYear: 'Next year',
  /**
   * The arrow before a page of twelve years.
   */
  previousYears: 'Previous years',
  /**
   * The arrow after a page of twelve years.
   */
  nextYears: 'Next years',
  /**
   * Names the month title button: "Choose month and year, March 2026".
   *
   * @param title The month and its year, in the locale's words.
   * @returns The button's name.
   */
  chooseMonth: (title: string) => `Choose month and year, ${title}`,
  /**
   * Names the year title button: "Choose year, 2026".
   *
   * @param year The year shown.
   * @returns The button's name.
   */
  chooseYear: (year: number) => `Choose year, ${year}`,
}

/**
 * The classes of the calendar's parts, by size.
 */
const PARTS = {
  sm: { nav: 'size-7 [&_svg]:size-3.5', navHeight: 'h-7', title: 'text-sm', weekday: 'h-6 text-xs', status: 'text-xs' },
  md: { nav: 'size-8 [&_svg]:size-4', navHeight: 'h-8', title: 'text-base', weekday: 'h-7 text-sm', status: 'text-sm' },
  lg: { nav: 'size-9 [&_svg]:size-4.5', navHeight: 'h-9', title: 'text-base', weekday: 'h-8 text-sm', status: 'text-sm' },
}

/**
 * Button's ghost hover, press and focus ring, for the small buttons.
 * Used by the month arrows and the titles, and by the buttons of `DatePicker`.
 */
export const GHOST = [
  'cursor-pointer text-foreground-muted',
  'transition-[color,background-color,scale] duration-120 hover:bg-eclipse/10 hover:text-foreground-primary hover:duration-150 active:duration-90 dark:hover:bg-snow/10',
  'motion-safe:active:scale-95 motion-reduce:active:brightness-90',
  'focus-visible:text-foreground-primary focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-current',
  'disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent disabled:active:scale-100',
].join(' ')

/**
 * The arrows beside a title.
 */
const NAV = tm('flex shrink-0 items-center justify-center', GHOST)

/**
 * The month title, and the year above the months.
 * A quiet button that opens the next level up.
 */
const TITLE_BUTTON = tm('inline-flex items-center gap-1 px-2 font-medium', GHOST, 'text-foreground-primary')

/**
 * The picked cells' fill, by state.
 * A picked day (or a time, in `DatePicker`) is filled in the state colour; a range's days between are tinted.
 */
export const FILL = {
  default: 'data-selected:bg-eclipse data-selected:text-snow data-in-range:bg-eclipse/8 dark:data-selected:bg-snow dark:data-selected:text-eclipse dark:data-in-range:bg-snow/12',
  brand: 'data-selected:bg-brand data-selected:text-brand-foreground data-in-range:bg-brand-alt data-in-range:text-brand-alt-foreground',
  error: 'data-selected:bg-error data-selected:text-error-foreground data-in-range:bg-error-alt data-in-range:text-error-alt-foreground',
  success: 'data-selected:bg-success data-selected:text-success-foreground data-in-range:bg-success-alt data-in-range:text-success-alt-foreground',
  warning: 'data-selected:bg-warning data-selected:text-warning-foreground data-in-range:bg-warning-alt data-in-range:text-warning-alt-foreground',
  info: 'data-selected:bg-info data-selected:text-info-foreground data-in-range:bg-info-alt data-in-range:text-info-alt-foreground',
}

/**
 * What every cell shares: a day, a month, a year, and a time in `DatePicker`.
 */
export const CELL = [
  'relative flex items-center justify-center text-foreground-primary tabular-nums select-none outline-none cursor-pointer',
  'transition-[background-color,color,scale] duration-120 not-data-selected:not-data-in-range:hover:bg-surface-secondary hover:duration-150 motion-safe:active:scale-95',
  'focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-eclipse dark:focus-visible:outline-snow',
  'aria-disabled:cursor-not-allowed aria-disabled:opacity-35 aria-disabled:hover:bg-transparent aria-disabled:active:scale-100',
]

//#endregion

//#region Styles

/**
 * The calendar's frame: a card, or nothing around the days.
 */
const frame = cva('inline-flex flex-col text-foreground-primary data-disabled:opacity-60', {
  variants: {
    variant: {
      card: 'border border-border bg-surface shadow-xs',
      plain: null,
    },
    size: { sm: null, md: null, lg: null },
    // one step rounder than the days inside it
    radius: { none: 'rounded-none', sm: 'rounded-md', md: 'rounded-lg', lg: 'rounded-xl', rounded: 'rounded-xl' },
  },
  compoundVariants: [
    { variant: 'card', size: 'sm', class: 'p-2' },
    { variant: 'card', size: 'md', class: 'p-2.5' },
    { variant: 'card', size: 'lg', class: 'p-3' },
  ],
  defaultVariants: { variant: 'card', size: 'md', radius: 'sm' },
})

/**
 * One day, ghost until hovered.
 * The picked day (a range's two ends) is filled, and the days between tinted. Today has a dot under it, a marked day one above.
 */
const day = cva(
  [
    ...CELL,
    // the days around the month: there, but quiet
    'data-outside:not-data-selected:text-foreground-muted',
    'aria-[current=date]:font-semibold aria-[current=date]:after:absolute aria-[current=date]:after:bottom-[15%] aria-[current=date]:after:size-1 aria-[current=date]:after:rounded-full aria-[current=date]:after:bg-current',
    'data-marked:before:absolute data-marked:before:top-[12%] data-marked:before:inset-e-[12%] data-marked:before:size-1.5 data-marked:before:rounded-full data-marked:before:bg-brand data-selected:data-marked:before:bg-current',
  ],
  {
    variants: {
      state: FILL,
      size: { sm: 'size-7 text-sm', md: 'size-8 text-sm', lg: 'size-9 text-base' },
      radius: { none: 'rounded-none', sm: 'rounded-xs', md: 'rounded-sm', lg: 'rounded-md', rounded: 'rounded-full' },
    },
    defaultVariants: { state: 'default', size: 'md', radius: 'sm' },
  }
)

/**
 * A month or a year in their grids.
 * Three across, as tall as a day.
 */
const pick = cva([...CELL, 'w-full aria-[current=date]:font-semibold'], {
  variants: {
    state: FILL,
    size: { sm: 'h-7 text-sm', md: 'h-8 text-sm', lg: 'h-9 text-base' },
    radius: { none: 'rounded-none', sm: 'rounded-xs', md: 'rounded-sm', lg: 'rounded-md', rounded: 'rounded-full' },
  },
  defaultVariants: { state: 'default', size: 'md', radius: 'sm' },
})

/**
 * Inner corners, a step tighter than the frame's, so they nest.
 */
export const corner = cva('', {
  variants: { radius: { none: 'rounded-none', sm: 'rounded-xs', md: 'rounded-sm', lg: 'rounded-md', rounded: 'rounded-full' } },
  defaultVariants: { radius: 'sm' },
})

//#endregion

//#region Helpers

/**
 * Keeps a number between two others.
 *
 * @param v The number.
 * @param lo The lowest it can be.
 * @param hi The highest it can be.
 * @returns The number, or the limit it went past.
 */
export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/**
 * Writes a number with at least two digits.
 *
 * @param n The number.
 * @returns The digits: `7` gives `07`.
 */
export const pad = (n: number) => String(n).padStart(2, '0')

/**
 * Swaps the special spaces in a formatted date or time for plain ones.
 * The server's and the browser's `Intl` can put different ones in, such as before PM, so the page would hydrate with other text.
 *
 * @param s The formatted text.
 * @returns The same text, with plain spaces.
 */
export const plain = (s: string) => s.replace(/[\u00a0\u202f\u2009]/g, ' ')

/**
 * Gives a mode's value when nothing is picked.
 *
 * @param mode The calendar's mode.
 * @returns `null`, a range with no ends, or an empty list.
 */
const emptyOf = (mode: string): Value =>
  mode === 'range' ? { start: null, end: null }
  : mode === 'multiple' ? []
  : null

/**
 * Turns an ISO date into a `Date`.
 * Dates are worked out in UTC, so no time zone or daylight-saving change can shift a day.
 *
 * @param iso The ISO date.
 * @returns Midnight of that day, in UTC.
 */
export const toDate = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d))
}

/**
 * Turns a `Date` into an ISO date.
 *
 * @param date The date, read in UTC.
 * @returns The ISO date.
 */
const toISO = (date: Date) => date.toISOString().slice(0, 10)

/**
 * Finds a date's day of the week.
 *
 * @param iso The ISO date.
 * @returns `0` for Sunday to `6` for Saturday.
 */
const weekday = (iso: string) => toDate(iso).getUTCDay()

/**
 * Moves a date by a number of days.
 *
 * @param iso The ISO date.
 * @param n The days to add; negative goes back.
 * @returns The new ISO date.
 */
const addDays = (iso: string, n: number) => {
  const d = toDate(iso)
  d.setUTCDate(d.getUTCDate() + n)
  return toISO(d)
}

/**
 * Moves a date by a number of months.
 * It keeps the day where it can: Jan 31 + 1 month is Feb 28.
 *
 * @param iso The ISO date.
 * @param n The months to add; negative goes back.
 * @returns The new ISO date.
 */
const addMonths = (iso: string, n: number) => {
  const d = toDate(iso)
  const dayOfMonth = d.getUTCDate()
  d.setUTCDate(1)
  d.setUTCMonth(d.getUTCMonth() + n)
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()
  d.setUTCDate(Math.min(dayOfMonth, last))
  return toISO(d)
}

/**
 * Finds today's date, where the person is.
 *
 * @returns Today, as an ISO date.
 */
export const todayISO = () => {
  const n = new Date()
  return toISO(new Date(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate())))
}

/**
 * Finds the month a date is in.
 *
 * @param iso The ISO date.
 * @returns The month's first day, as an ISO date.
 */
const monthOf = (iso: string) => `${iso.slice(0, 7)}-01`

/**
 * Finds the year a date is in.
 *
 * @param iso The ISO date.
 * @returns The year.
 */
const yearOf = (iso: string) => Number(iso.slice(0, 4))

/**
 * Finds the page of twelve years that holds a year: 2016–2027, 2028–2039…
 *
 * @param y The year.
 * @returns The page's first year.
 */
const pageOf = (y: number) => Math.floor(y / 12) * 12

/**
 * Lays out a month's weeks, from the first column on or before the 1st.
 * There are always six, so the calendar's height never jumps.
 *
 * @param month The month's first day, as an ISO date.
 * @param firstDay The first column's weekday, `0` for Sunday.
 * @returns Six weeks of seven ISO dates.
 */
const weeksOf = (month: string, firstDay: number) => {
  const from = addDays(month, -((weekday(month) - firstDay + 7) % 7))
  return Array.from({ length: 6 }, (_, w) => Array.from({ length: 7 }, (_, d) => addDays(from, w * 7 + d)))
}

/**
 * Keeps a date between two limits.
 *
 * @param iso The ISO date.
 * @param min The earliest it can be, if there's a limit.
 * @param max The latest it can be, if there's a limit.
 * @returns The date, or the limit it went past.
 */
export const clampISO = (iso: string, min?: string, max?: string) =>
  min && iso < min ? min
  : max && iso > max ? max
  : iso

/**
 * Prepares the locale's words for the calendar.
 *
 * @param locale A BCP 47 locale.
 * @returns A formatter for each text the calendar shows or reads out, and `weekStart`, the locale's first weekday.
 */
function formats(locale: string) {
  const at = (options: Intl.DateTimeFormatOptions) => {
    const f = new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' })
    return (iso: string) => plain(f.format(toDate(iso)))
  }
  const years = new Intl.DateTimeFormat(locale, { year: 'numeric', timeZone: 'UTC' })
  return {
    full: at({ weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }),
    title: at({ month: 'long', year: 'numeric' }),
    monthShort: at({ month: 'short' }),
    year: (y: number) => plain(years.format(new Date(Date.UTC(y, 6, 1)))),
    weekdayShort: at({ weekday: 'short' }),
    weekdayLong: at({ weekday: 'long' }),
    weekStart: firstDayOf(locale),
  }
}

/**
 * Finds the locale's first day of the week, where the browser knows it.
 *
 * @param locale A BCP 47 locale.
 * @returns `0` for Sunday to `6` for Saturday; Sunday when the browser can't tell.
 */
function firstDayOf(locale: string) {
  try {
    const l = new Intl.Locale(locale) as Intl.Locale & { getWeekInfo?: () => { firstDay: number }; weekInfo?: { firstDay: number } }
    const info = l.getWeekInfo?.() ?? l.weekInfo
    if (info) return info.firstDay % 7
  } catch {}
  return 0
}

/**
 * The arrow of the month buttons and the titles.
 * It points forward, and mirrors on a right-to-left page.
 *
 * @param props `flip` points it back.
 * @returns The icon.
 */
const ChevronIcon = ({ flip }: { flip?: boolean }) => (
  <svg viewBox='0 0 16 16' fill='none' stroke='currentColor' strokeWidth='1.5' strokeLinecap='round' strokeLinejoin='round' aria-hidden='true' className={tm(flip && 'rotate-180', 'rtl:-scale-x-100')}>
    <path d='m6 4 4 4-4 4' />
  </svg>
)

//#endregion
