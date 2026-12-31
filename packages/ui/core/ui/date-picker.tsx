'use client'

import { type ChangeEvent, type ComponentProps, type FC, type FormEvent, type KeyboardEvent, Fragment, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Calendar, CELL, clamp, clampISO, corner, type DateRange, FILL, GHOST, pad, plain, toDate, todayISO } from './calendar'
import { FieldMessage, messageId } from './field-message'
import { Label } from './label'
import { followAnchor, placeBeside } from '../utils/position'
import { latinDigits } from '../utils/digits'
import { useLocale, useRadius, useSize } from '../utils/theme'
import { tm, cva, type VariantProps } from '../utils/tw-merge'

//#region Component

/**
 * // core/ui/date-picker.tsx
 * Figma source: → Date picker;
 *
 * A date and time field, built like Input: a label, the field, and a hint or an error under it. Type the value
 * (as the placeholder shows: MM/DD/YYYY and hh:mm AM in `en-US`), or open the picker with the button or Alt+↓.
 *
 * `type` sets what it holds, with the same values as the native inputs:
 * - `date` (the default): `'2026-12-31'`, picked from a calendar.
 * - `time`: `'14:30'`, picked from a list of times every `timeStep` minutes (any minute can be typed).
 * - `datetime`: `'2026-12-31T14:30'`: a date field and a time field side by side, a calendar and the times beside it.
 * `mode='range'` picks an interval of dates: two fields, two months side by side, and a band between the start
 * and the end that follows the pointer while the end is being picked.
 *
 * Values are ISO strings, so they pass from a server component and send as is with the form. Typed text is read
 * when a field is left or Enter is pressed; text that can't be read, falls outside `min` and `max`, or ends before
 * it starts, gets a message under the field, and the form won't submit until it's fixed. The calendar follows the
 * ARIA date picker pattern: the arrow keys move a day or a week, Page Up and Page Down a month (with Shift, a year),
 * Home and End the week, Enter picks, Escape closes. In the times, ↑ and ↓ move, Home and End go to the ends.
 *
 * The calendar is {@link Calendar}, so this file needs `core/ui/calendar.tsx` beside it.
 *
 * @param props The type, the mode and its value, the limits, and the look.
 * @returns The field and its picker.
 */
const DatePicker: FC<Props> = (props) => {
  const {
    mode = 'single',
    type = 'date',
    label,
    description,
    error,
    placeholder,
    variant,
    state,
    size: sizeProp,
    radius: radiusProp,
    id,
    name,
    value,
    defaultValue,
    onValueChange,
    min,
    max,
    timeStep = 30,
    locale: localeProp,
    labels: labelsProp,
    weekStartsOn,
    required,
    disabled,
    className,
    ...aria
  } = props as AllProps
  const size = useSize(sizeProp)
  const locale = useLocale(localeProp)
  const radius = useRadius(radiusProp)
  const isRange = mode === 'range'
  // a range is always of dates
  const kind = isRange ? 'date' : type
  const hasDate = kind !== 'time'
  const hasTime = kind !== 'date'
  // what each text field holds: one date or time, a range's start and end, or a date and its time
  const kinds: Kind[] =
    isRange ? ['date', 'date']
    : kind === 'datetime' ? ['date', 'time']
    : [kind]
  const fields = kinds.map((_, i) => i)

  // `min` and `max` in the type's own format; a datetime's split into its date and its time
  const minDate = kind === 'time' ? undefined : min?.slice(0, 10)
  const maxDate = kind === 'time' ? undefined : max?.slice(0, 10)
  const minTime =
    kind === 'time' ? min
    : kind === 'datetime' ? min?.slice(11, 16) || undefined
    : undefined
  const maxTime =
    kind === 'time' ? max
    : kind === 'datetime' ? max?.slice(11, 16) || undefined
    : undefined

  const autoId = useId()
  const inputId = id ?? autoId
  const dialogId = `${inputId}-dialog`

  const root = useRef<HTMLDivElement>(null)
  const field = useRef<HTMLDivElement>(null)
  const startRef = useRef<HTMLInputElement>(null)
  const endRef = useRef<HTMLInputElement>(null)
  const inputs = [startRef, endRef]
  const buttonRef = useRef<HTMLButtonElement>(null)
  const pop = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLDivElement>(null)

  const fmt = useMemo(() => formats(locale), [locale])
  const t = { ...LABELS, ...labelsProp }
  const slots = useMemo(() => timesEvery(timeStep), [timeStep])
  // a field's text for its value, and its value for a text
  const show = useCallback(
    (i: number, v: string | null) =>
      !v ? ''
      : kinds[i] === 'time' ? fmt.time(v)
      : fmt.short(v),
    [fmt, kinds.join()]
  ) // eslint-disable-line react-hooks/exhaustive-deps
  const parseAt = (i: number, t: string) => (kinds[i] === 'time' ? fmt.parseTime(t) : fmt.parse(t))

  // ─── value: two parts inside (a date or time leaves the second empty); the texts are what's typed ──
  const toPair = (v: AllProps['value']): Pair => {
    if (isRange) return [(v as DateRange | null | undefined)?.start ?? null, (v as DateRange | null | undefined)?.end ?? null]
    const s = (v as string | null | undefined) ?? null
    if (kind === 'datetime') return s ? [s.slice(0, 10), s.slice(11, 16) || null] : [null, null]
    return [s, null]
  }
  const fromPair = (p: Pair) =>
    isRange ? { start: p[0], end: p[1] }
    : kind === 'datetime' ?
      p[0] && p[1] ?
        `${p[0]}T${p[1]}`
      : null
    : p[0]

  const controlled = value !== undefined
  const [own, setOwn] = useState<Pair>(() => toPair(defaultValue))
  // a datetime with only its date or its time: a controlled value can't carry half, so the half is kept here
  const [partial, setPartial] = useState<Pair>([null, null])
  const current: Pair =
    !controlled ? own
    : value != null ? toPair(value)
    : kind === 'datetime' ? partial
    : [null, null]
  const [texts, setTexts] = useState<[string, string]>(() => [show(0, current[0]), show(1, current[1])])
  const setTextAt = (i: number, t: string) => setTexts((ts) => (i === 0 ? [t, ts[1]] : [ts[0], t]))

  // a new value, from a pick or from outside, rewrites its own field in the field's format (and leaves the other alone)
  const shownFor = useRef<Pair>(current)
  useEffect(() => {
    const before = shownFor.current
    if (before[0] === current[0] && before[1] === current[1]) return
    shownFor.current = current
    setTexts((ts) => [before[0] === current[0] ? ts[0] : show(0, current[0]), before[1] === current[1] ? ts[1] : show(1, current[1])])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current[0], current[1], show])

  // `at`: the field the change came from, so an unchanged value still gets its text tidied
  const commit = (next: Pair, at?: number) => {
    if (next[0] === current[0] && next[1] === current[1]) {
      if (at !== undefined) setTextAt(at, show(at, next[at]))
      return
    }
    if (!controlled) setOwn(next)
    if (kind === 'datetime') setPartial(next)
    const before = fromPair(current)
    const after = fromPair(next)
    // a datetime changes only once both halves are in (or one goes)
    if (JSON.stringify(before) !== JSON.stringify(after)) (onValueChange as ((v: unknown) => void) | undefined)?.(after)
  }

  // ─── validation, as on Input: shown once a field was typed in and left, or the form was submitted ──
  const [messages, setMessages] = useState<(string | undefined)[]>([])
  const touched = useRef([false, false])

  // a time's limits: a time field's own, or a datetime's on the first and last day
  const timeLimits = (date: string | null | undefined) => ({
    lo: kind === 'time' || (date && date === minDate) ? minTime : undefined,
    hi: kind === 'time' || (date && date === maxDate) ? maxTime : undefined,
  })

  const problem = (values: string[], i: number) => {
    const text = values[i]?.trim() ?? ''
    if (text === '') return ''
    if (kinds[i] === 'time') {
      const v = fmt.parseTime(text)
      if (!v) return t.enterTime(fmt.timePattern)
      const { lo, hi } = timeLimits(kind === 'datetime' ? fmt.parse(values[0] ?? '') : null)
      if (lo && v < lo) return t.timeTooEarly(fmt.time(lo))
      if (hi && v > hi) return t.timeTooLate(fmt.time(hi))
      return ''
    }
    const iso = fmt.parse(text)
    if (!iso) return t.enterDate(fmt.pattern)
    if (minDate && iso < minDate) return t.dateTooEarly(fmt.long(minDate))
    if (maxDate && iso > maxDate) return t.dateTooLate(fmt.long(maxDate))
    if (isRange && i === 1) {
      const start = fmt.parse(values[0] ?? '')
      if (start && iso < start) return t.endBeforeStart
    }
    return ''
  }
  const domValues = () => inputs.map((r) => r.current?.value ?? '')
  // through setCustomValidity, so the form's own check (and :invalid) sees it too
  const check = (i: number) => {
    const el = inputs[i].current
    if (!el) return undefined
    el.setCustomValidity(problem(domValues(), i))
    return el.validity.valid ? undefined : el.validationMessage
  }
  useEffect(() => {
    fields.forEach(check)
  })
  // every touched field's message follows every keystroke, so it goes the moment the value is right
  const refresh = () => setMessages(fields.map((i) => (touched.current[i] ? check(i) : undefined)))

  // what the form sends and the picker starts from: each typed value once it reads as one
  const drafts = [0, 1].map((i) => (i < kinds.length && problem(texts, i) === '' ? (parseAt(i, texts[i]) ?? null) : null))

  // a form reset clears the messages, and puts the default back
  useEffect(() => {
    const form = startRef.current?.form
    if (!form) return
    const reset = () => {
      touched.current = [false, false]
      setMessages([])
      setOpen(false)
      // the reset event fires before the values change back
      setTimeout(() => {
        const back = toPair(defaultValue)
        if (!controlled) setOwn(back)
        setPartial([null, null])
        setTexts([show(0, back[0]), show(1, back[1])])
      })
    }
    form.addEventListener('reset', reset)
    return () => form.removeEventListener('reset', reset)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [controlled, defaultValue, show])

  // a field's text becomes its value when it reads as one; an emptied field clears it
  const read = (i: number) => {
    const values = domValues()
    const next: Pair = [...current]
    if (values[i].trim() === '') next[i] = null
    else if (problem(values, i) === '') next[i] = parseAt(i, values[i])!
    else return
    commit(next, i)
  }

  const handleChange = (i: number) => (e: ChangeEvent<HTMLInputElement>) => {
    setTextAt(i, e.target.value)
    refresh()
  }

  const handleBlur = (i: number) => () => {
    // leaving an empty field you never typed in isn't a mistake yet
    if (inputs[i].current?.value) touched.current[i] = true
    refresh()
    read(i)
  }

  const handleInvalid = (e: FormEvent<HTMLInputElement>) => {
    const el = e.currentTarget
    // our message instead of the browser's bubble, and focus on the first field to fix
    e.preventDefault()
    fields.forEach((i) => inputs[i].current === el && (touched.current[i] = true))
    refresh()
    if (el.form?.querySelector(':invalid') === el) el.focus()
  }

  const handleInputKeyDown = (i: number) => (e: KeyboardEvent<HTMLInputElement>) => {
    // Enter reads the value (and still submits the form); Alt+↓ opens the picker, at this field's part
    if (e.key === 'Enter') read(i)
    if (e.key === 'ArrowDown' && e.altKey) {
      e.preventDefault()
      openPicker(i)
    }
  }

  // ─── the picker ─────────────────────────────────────────────────────────────
  const [open, setOpen] = useState(false)
  // the day the calendar opens on, and the time the keyboard is on
  const [startDay, setStartDay] = useState('')
  const [focusedTime, setFocusedTime] = useState('')
  const [today, setToday] = useState('')
  // a range: is the next pick its start (0) or its end (1)?
  const [picking, setPicking] = useState(0)
  // where focus goes after the next render: the calendar's day, or a time
  const focusTarget = useRef<'day' | 'time' | null>(null)
  const [focusTick, setFocusTick] = useState(0)
  const focusNext = (target: 'day' | 'time') => {
    focusTarget.current = target
    setFocusTick((n) => n + 1)
  }

  const first = drafts[0] ?? current[0]
  const second = drafts[1] ?? current[1]
  // the date and the time the picker works on
  const dateValue = hasDate ? first : null
  const timeValue =
    kind === 'time' ? first
    : kind === 'datetime' ? second
    : null

  const dayOk = (iso: string) => (!minDate || iso >= minDate) && (!maxDate || iso <= maxDate)
  const timeOk = (t: string, date = dateValue) => {
    const { lo, hi } = timeLimits(date)
    return (!lo || t >= lo) && (!hi || t <= hi)
  }

  const openPicker = (from = 0) => {
    if (disabled || open) return
    const now = todayISO()
    setToday(now)
    if (hasDate) {
      // a range with only a start, or opened from its end field, goes on to the end
      const pick = isRange && first && (from === 1 || !second) ? 1 : 0
      setPicking(pick)
      setStartDay((pick === 1 ? (second ?? first) : dateValue) ?? clampISO(now, minDate, maxDate))
    }
    if (hasTime) setFocusedTime(nearest(slots, timeValue ?? nowTime()))
    focusNext(kind === 'time' || (kind === 'datetime' && from === 1) ? 'time' : 'day')
    setOpen(true)
  }

  const close = useCallback((returnFocus: boolean) => {
    setOpen(false)
    if (returnFocus) buttonRef.current?.focus({ preventScroll: true })
  }, [])

  // a day from the calendar; the picked one again gives `null`, which keeps it here
  const chooseDay = (day: string | null) => {
    const iso = day ?? dateValue
    setMessages([])
    if (kind === 'datetime') {
      commit([iso, second])
      // with a time already in, the pick is done; without one, on to the times
      if (second) return close(true)
      setFocusedTime(nearest(slots, focusedTime))
      return focusNext('time')
    }
    commit([iso, null])
    close(true)
  }

  // while the end is being picked, the calendar holds only the start, so the next pick changes the end alone
  const pickingEnd = isRange && !!first && (picking === 1 || !second)
  const chooseRange = ({ start, end }: DateRange) => {
    setMessages([])
    commit([start, end])
    // the picker stays open for the end
    if (end) close(true)
    else setPicking(1)
  }

  const chooseTime = (t: string) => {
    if (!timeOk(t)) return
    setMessages([])
    if (kind === 'time') {
      commit([t, null])
      return close(true)
    }
    commit([first, t])
    // a datetime closes once it has both; a time picked first sends you to the calendar
    if (first) close(true)
    else focusNext('day')
  }

  const now = () => {
    const t = nowTime()
    setMessages([])
    commit(
      kind === 'time' ? [t, null]
      : kind === 'datetime' ? [today, t]
      : [today, null]
    )
    close(true)
  }
  const nowOk =
    kind === 'time' ? timeOk(nowTime())
    : kind === 'datetime' ? dayOk(today) && timeOk(nowTime(), today)
    : dayOk(today)

  const clear = () => {
    commit([null, null])
    setMessages([])
    if (!isRange) return close(true)
    setPicking(0)
  }

  const handleListKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const at = Math.max(0, slots.indexOf(focusedTime))
    // Page Up and Page Down jump an hour
    const hour = Math.max(1, Math.round(60 / timeStep))
    const to: Record<string, number> = { ArrowDown: at + 1, ArrowUp: at - 1, PageDown: at + hour, PageUp: at - hour, Home: 0, End: slots.length - 1 }
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      return chooseTime(focusedTime)
    }
    if (!(e.key in to)) return
    e.preventDefault()
    setFocusedTime(slots[clamp(to[e.key], 0, slots.length - 1)])
    focusNext('time')
  }

  // ─── the popover: in the top layer, under the field, flipped up when there's no room ────
  const place = useCallback(() => {
    const el = pop.current
    const anchor = field.current
    if (!el || !anchor) return
    el.dataset.side = placeBeside(el, anchor.getBoundingClientRect(), { gap: GAP, stay: false })
  }, [])

  useLayoutEffect(() => {
    const el = pop.current
    if (!el) return
    if (open && !el.matches(':popover-open')) {
      el.showPopover()
      place()
      // the chosen (or nearest) time sits in the middle of the list
      const list = listRef.current
      const slot = list?.querySelector<HTMLElement>('[tabindex="0"]')
      if (list && slot) list.scrollTop = slot.offsetTop - list.clientHeight / 2 + slot.offsetHeight / 2
    } else if (!open && el.matches(':popover-open')) el.hidePopover()
  }, [open, place])

  // focus moves from the calendar to the times (and back) as a datetime is picked; inside the calendar, it moves its own
  useEffect(() => {
    const target = focusTarget.current
    if (!open || !target) return
    focusTarget.current = null
    const el = target === 'day' ? pop.current?.querySelector<HTMLElement>('[data-date][tabindex="0"]') : listRef.current?.querySelector<HTMLElement>(`[data-time="${focusedTime}"]`)
    el?.focus({ preventScroll: true })
    if (target === 'time') el?.scrollIntoView({ block: 'nearest' })
  }, [open, focusedTime, focusTick])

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

  // ─── the field ──────────────────────────────────────────────────────────────
  const message = error ?? messages.find(Boolean)
  const invalid = !!message
  const describedBy = [messageId(inputId, { description, error: message }), aria['aria-describedby']].filter(Boolean).join(' ') || undefined
  const part = PARTS[size ?? 'md']
  const named = label ?? aria['aria-label'] ?? (isRange ? t.dates : t.date)
  // a field of two parts names each: "Stay, start", "Meeting, time"
  const partName = (i: number) =>
    `${named}, ${
      isRange ?
        i === 0 ?
          t.start
        : t.end
      : i === 0 ? t.datePart
      : t.timePart
    }`

  const trigger =
    isRange ?
      current[0] && current[1] ?
        t.changeDates(fmt.long(current[0]), fmt.long(current[1]))
      : t.chooseDates
    : kind === 'time' ?
      current[0] ?
        t.changeTime(fmt.time(current[0]))
      : t.chooseTime
    : kind === 'datetime' ?
      current[0] && current[1] ?
        t.changeDateTime(fmt.long(current[0]), fmt.time(current[1]))
      : t.chooseDateTime
    : current[0] ? t.changeDate(fmt.long(current[0]))
    : t.chooseDate

  // what the form sends: ISO values, whatever the field shows
  const sent =
    isRange ? [drafts[0], drafts[1]]
    : kind === 'datetime' ? [drafts[0] && drafts[1] ? `${drafts[0]}T${drafts[1]}` : null]
    : [drafts[0]]

  const pickerName =
    isRange ? t.chooseDates
    : kind === 'time' ? t.chooseTime
    : kind === 'datetime' ? t.chooseDateTime
    : t.chooseDate
  // what the calendar takes in both modes
  const calendar = { 'variant': 'plain', state, size, radius, locale, weekStartsOn, 'labels': labelsProp, 'min': minDate, 'max': maxDate, 'defaultFocused': startDay, 'aria-label': pickerName } as const

  return (
    <div ref={root} data-slot='date-picker' data-mode={mode} data-type={kind} className={tm('flex w-full flex-col gap-1.5', className)}>
      {label && (
        <Label htmlFor={inputId} size={size} required={required} disabled={disabled}>
          {label}
        </Label>
      )}

      <div
        ref={field}
        data-open={open || undefined}
        data-invalid={invalid || undefined}
        data-disabled={disabled || undefined}
        className={tm(styles({ variant, state, size, radius }), 'pe-1')}
        // a click on the padding puts the cursor in the (first) field
        onMouseDown={(e) => {
          const t = e.target as HTMLElement
          if (t.tagName === 'INPUT' || t.closest('button')) return
          e.preventDefault()
          startRef.current?.focus()
        }}>
        {fields.map((i) => (
          <Fragment key={i}>
            {i === 1 && isRange && (
              <span aria-hidden='true' className='shrink-0 text-foreground-muted'>
                –
              </span>
            )}
            <input
              ref={inputs[i]}
              id={i === 0 ? inputId : `${inputId}-${kinds[1] === 'time' ? 'time' : 'end'}`}
              type='text'
              inputMode={kinds[i] === 'date' ? 'numeric' : 'text'}
              autoComplete='off'
              spellCheck={false}
              placeholder={(kinds.length === 1 && placeholder) || (kinds[i] === 'time' ? fmt.timePattern : fmt.pattern)}
              value={texts[i]}
              required={required}
              disabled={disabled}
              aria-label={
                kinds.length > 1 ? partName(i)
                : label ?
                  undefined
                : aria['aria-label']
              }
              aria-labelledby={label || kinds.length > 1 ? undefined : aria['aria-labelledby']}
              aria-invalid={!!messages[i] || !!error || undefined}
              aria-describedby={describedBy}
              onChange={handleChange(i)}
              onBlur={handleBlur(i)}
              onInvalid={handleInvalid}
              onKeyDown={handleInputKeyDown(i)}
              className={tm(
                'h-full min-w-0 flex-1 bg-transparent text-field-foreground tabular-nums outline-none placeholder:text-field-placeholder disabled:cursor-not-allowed',
                // two parts side by side: each as wide as its text (or a fixed width where the browser can't size to it)
                kinds.length > 1 && 'flex-none field-sizing-content supports-[field-sizing:content]:w-auto',
                kinds.length > 1 && (kinds[i] === 'time' ? 'w-[9ch]' : 'w-[11ch]')
              )}
            />
          </Fragment>
        ))}

        <button
          ref={buttonRef}
          type='button'
          aria-label={trigger}
          aria-haspopup='dialog'
          aria-expanded={open}
          aria-controls={dialogId}
          disabled={disabled}
          onClick={() => (open ? close(true) : openPicker())}
          className={tm(TRIGGER, part.trigger, corner({ radius }), 'ms-auto')}>
          {kind === 'time' ?
            <ClockIcon />
          : <CalendarIcon />}
        </button>
      </div>

      <FieldMessage fieldId={inputId} description={description} error={message} />

      {/* a range sends two values under one name, start then end */}
      {name && sent.map((v, i) => <input key={i} type='hidden' name={name} value={v ?? ''} disabled={disabled} />)}

      <div
        ref={pop}
        id={dialogId}
        popover='manual'
        role='dialog'
        aria-label={pickerName}
        data-slot='date-picker-popover'
        onKeyDown={(e) => {
          if (e.key !== 'Escape') return
          e.stopPropagation()
          // in the months or the years, the calendar took it to go back to the days
          if (e.defaultPrevented) return
          e.preventDefault()
          close(true)
        }}
        // Tab out of the picker closes it
        onBlur={(e) => {
          const to = e.relatedTarget as Node | null
          if (to && !pop.current?.contains(to) && !root.current?.contains(to)) close(false)
        }}
        className={popover({ radius, size })}>
        {open && (
          <>
            <div className='flex gap-3'>
              {hasDate && (isRange ? <Calendar {...calendar} mode='range' status={false} value={{ start: first, end: pickingEnd ? null : second }} onValueChange={chooseRange} /> : <Calendar {...calendar} value={dateValue} onValueChange={chooseDay} />)}

              {hasTime && (
                // beside a calendar, the times are as tall as it is and scroll; alone, they get a height of their own
                <div className={tm('flex flex-col', kind === 'datetime' && 'border-s border-border ps-3')}>
                  {kind === 'datetime' && (
                    <div className={tm('flex shrink-0 items-center justify-center pb-2 font-medium text-foreground-primary', part.title)}>
                      <span className={tm('flex items-center', part.navHeight)}>{t.time}</span>
                    </div>
                  )}
                  <div className={tm('relative', kind === 'datetime' ? tm('min-h-0 flex-1', part.listWidth) : part.list)}>
                    <div
                      ref={listRef}
                      role='listbox'
                      aria-label={t.time}
                      onKeyDown={handleListKeyDown}
                      // a 2px inset, so a focused time's ring isn't cut by the scroll edge
                      className='absolute inset-0 flex flex-col gap-0.5 overflow-y-auto overscroll-contain p-0.5 scrollbar-thin'>
                      {slots.map((t) => (
                        <button
                          key={t}
                          type='button'
                          role='option'
                          data-time={t}
                          data-selected={t === timeValue || undefined}
                          aria-selected={t === timeValue}
                          aria-disabled={!timeOk(t) || undefined}
                          tabIndex={t === focusedTime ? 0 : -1}
                          onClick={() => chooseTime(t)}
                          onFocus={() => t !== focusedTime && setFocusedTime(t)}
                          className={slot({ state, size, radius })}>
                          {fmt.time(t)}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className='mt-2 flex items-center justify-between gap-2 border-t border-border pt-2'>
              {isRange ?
                // what the next pick does, said where the eyes are (and read out)
                <span aria-live='polite' className={tm('text-foreground-muted', part.status)}>
                  {pickingEnd ? t.pickEnd : t.pickStart}
                </span>
              : <button type='button' disabled={!nowOk} onClick={now} className={tm(TEXT_BUTTON, part.text, corner({ radius }))}>
                  {kind === 'date' ? t.today : t.now}
                </button>
              }
              {(current[0] || current[1]) && (
                <button type='button' onClick={clear} className={tm(TEXT_BUTTON, part.text, corner({ radius }))}>
                  Clear
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
DatePicker.displayName = 'DatePicker'

export { DatePicker }

//#endregion

//#region Types

export type { DateRange }

/**
 * What a field holds: a date, a time, or both.
 */
type Kind = 'date' | 'time' | 'datetime'

/**
 * The value's two parts, `null` where there's none.
 * A range's start and end, or a datetime's date and time; a lone date or time leaves the second empty.
 */
type Pair = [string | null, string | null]

/**
 * The words that can be changed: the field's own, and the calendar's.
 */
type Labels = Partial<typeof LABELS> & ComponentProps<typeof Calendar>['labels']

/**
 * The props both modes take.
 * Without a `label`, the field needs an `aria-label` or an `aria-labelledby`.
 */
type Common = VariantProps<typeof styles> & {
  /**
   * A hint under the field.
   * An error message takes its place while there is one.
   */
  'description'?: string
  /**
   * An error from outside, such as the server's "No tables left that day".
   * Shown and announced at once.
   */
  'error'?: string
  /**
   * Shown while a one-part field is empty.
   * The format by default: "MM/DD/YYYY" or "hh:mm AM" in `en-US`.
   */
  'placeholder'?: string
  /**
   * The (first) text field's id, which the label points at.
   */
  'id'?: string
  /**
   * Sends the value with the form, as `2026-12-31`, `14:30` or `2026-12-31T14:30`.
   * A range sends two values under it, start then end.
   */
  'name'?: string
  /**
   * The earliest value that can be picked, in the type's format.
   * Such as `2026-01-01`, `09:00` or `2026-01-01T09:00`.
   */
  'min'?: string
  /**
   * The latest value that can be picked, in the type's format.
   */
  'max'?: string
  /**
   * The field's format and the picker's words; the theme's by default, which is `en-US` without one.
   * `en-GB` reads 31/12/2026 and 14:30.
   */
  'locale'?: string
  /**
   * The words read out by screen readers.
   * Pass the ones to change, such as a translation.
   */
  'labels'?: Labels
  /**
   * The calendar's first column: `0` for Sunday, `1` for Monday.
   * The locale's by default.
   */
  'weekStartsOn'?: number
  /**
   * Blocks the form's submit until there's a value.
   */
  'required'?: boolean
  /**
   * Dims the field and ignores input.
   */
  'disabled'?: boolean
  /**
   * The field's name, when no label is shown.
   */
  'aria-label'?: string
  /**
   * The id of the text that names the field, when it's elsewhere on the page.
   */
  'aria-labelledby'?: string
  /**
   * The id of more text about the field, read after the hint or the error.
   */
  'aria-describedby'?: string
  /**
   * Extra classes for the wrapper.
   */
  'className'?: string
} & ({ label: string } | { 'label'?: undefined; 'aria-label': string } | { 'label'?: undefined; 'aria-labelledby': string })

/**
 * The date picker's props: the common ones, and the value in its mode's shape.
 */
type Props = Common &
  (
    | {
        /**
         * One value, the default.
         */
        mode?: 'single'
        /**
         * What it holds, as the native inputs; `date` by default.
         * - `date`: `2026-12-31`
         * - `time`: `14:30`
         * - `datetime`: `2026-12-31T14:30`
         */
        type?: Kind
        /**
         * The value, controlled, in the type's format, or `null` for none.
         */
        value?: string | null
        /**
         * The value to start with, uncontrolled.
         */
        defaultValue?: string | null
        /**
         * Called with the new value, or `null` when it's emptied.
         * A datetime's comes once it has both its date and its time.
         */
        onValueChange?: (value: string | null) => void
        /**
         * Minutes between the times in the list, `30` by default.
         */
        timeStep?: number
      }
    | {
        /**
         * An interval of dates, with a start and an end.
         */
        mode: 'range'
        /**
         * A range is always of dates.
         */
        type?: 'date'
        /**
         * The interval, controlled: `{ start: '2026-12-18', end: '2026-12-22' }`.
         */
        value?: DateRange | null
        /**
         * The interval to start with, uncontrolled.
         */
        defaultValue?: DateRange | null
        /**
         * Called with the new interval, on every change.
         * After the start is picked, `end` is `null` until the end is.
         */
        onValueChange?: (value: DateRange) => void
        /**
         * For times only.
         */
        timeStep?: undefined
      }
  )

/**
 * Every prop of both modes, as optional: what the body reads.
 */
type AllProps = Omit<Common, 'label' | 'aria-label'> & {
  /**
   * One value, or an interval.
   */
  'mode'?: 'single' | 'range'
  /**
   * What it holds.
   */
  'type'?: Kind
  /**
   * The text above the field.
   */
  'label'?: string
  /**
   * The field's name, when no label is shown.
   */
  'aria-label'?: string
  /**
   * The value, controlled, in either mode's shape.
   */
  'value'?: string | DateRange | null
  /**
   * The value to start with, in either mode's shape.
   */
  'defaultValue'?: string | DateRange | null
  /**
   * Called with the new value; cast to the mode's shape where it's called.
   */
  'onValueChange'?: (value: never) => void
  /**
   * Minutes between the times in the list.
   */
  'timeStep'?: number
}

//#endregion

//#region Constants

/**
 * The words it shows and reads out, in English.
 * Pass `labels` to translate them. The words inside the calendar, such as "Previous month", are the ones of {@link Calendar}.
 */
const LABELS = {
  /**
   * The field's name when it has none.
   */
  date: 'Date',
  /**
   * A range's name when it has none.
   */
  dates: 'Dates',
  /**
   * A range's first field: "Stay, start".
   */
  start: 'start',
  /**
   * A range's second field: "Stay, end".
   */
  end: 'end',
  /**
   * A datetime's first field: "Meeting, date".
   */
  datePart: 'date',
  /**
   * A datetime's second field: "Meeting, time".
   */
  timePart: 'time',
  /**
   * The button and the picker of an empty date.
   */
  chooseDate: 'Choose date',
  /**
   * The button and the picker of an empty range.
   */
  chooseDates: 'Choose dates',
  /**
   * The button and the picker of an empty time.
   */
  chooseTime: 'Choose time',
  /**
   * The button and the picker of an empty datetime.
   */
  chooseDateTime: 'Choose date and time',
  /**
   * Names the button once there's a date: "Change date, March 3, 2026".
   *
   * @param date The date, in words.
   * @returns The button's name.
   */
  changeDate: (date: string) => `Change date, ${date}`,
  /**
   * Names the button once there's a range.
   *
   * @param from The start, in words.
   * @param to The end, in words.
   * @returns The button's name.
   */
  changeDates: (from: string, to: string) => `Change dates, ${from} to ${to}`,
  /**
   * Names the button once there's a time.
   *
   * @param time The time, on the locale's clock.
   * @returns The button's name.
   */
  changeTime: (time: string) => `Change time, ${time}`,
  /**
   * Names the button once there's a date and a time.
   *
   * @param date The date, in words.
   * @param time The time, on the locale's clock.
   * @returns The button's name.
   */
  changeDateTime: (date: string, time: string) => `Change date and time, ${date}, ${time}`,
  /**
   * The list of times, and the title above it.
   */
  time: 'Time',
  /**
   * The button that picks today.
   */
  today: 'Today',
  /**
   * The button that picks this minute.
   */
  now: 'Now',
  /**
   * Shown under a range's calendar while the next pick is its start.
   */
  pickStart: 'Pick the start date',
  /**
   * Shown under a range's calendar while the next pick is its end.
   */
  pickEnd: 'Pick the end date',
  /**
   * The message for text that isn't a date.
   *
   * @param pattern The format to type.
   * @returns The message.
   */
  enterDate: (pattern: string) => `Enter a date as ${pattern}.`,
  /**
   * The message for text that isn't a time.
   *
   * @param pattern The format to type.
   * @returns The message.
   */
  enterTime: (pattern: string) => `Enter a time as ${pattern}.`,
  /**
   * The message for a date before `min`.
   *
   * @param min The earliest date, in words.
   * @returns The message.
   */
  dateTooEarly: (min: string) => `Pick a date on or after ${min}.`,
  /**
   * The message for a date after `max`.
   *
   * @param max The latest date, in words.
   * @returns The message.
   */
  dateTooLate: (max: string) => `Pick a date on or before ${max}.`,
  /**
   * The message for a time before `min`.
   *
   * @param min The earliest time.
   * @returns The message.
   */
  timeTooEarly: (min: string) => `Pick a time at or after ${min}.`,
  /**
   * The message for a time after `max`.
   *
   * @param max The latest time.
   * @returns The message.
   */
  timeTooLate: (max: string) => `Pick a time at or before ${max}.`,
  /**
   * The message for a range that ends before it starts.
   */
  endBeforeStart: 'The end date can’t be before the start date.',
}

/**
 * The px between the field and the picker.
 */
const GAP = 4

/**
 * The classes of the picker's parts, by size.
 * `navHeight` and `title` match the calendar's, so the times' title lines up with the month's.
 */
const PARTS = {
  sm: { trigger: 'size-5 [&_svg]:size-3.5', navHeight: 'h-7', title: 'text-sm', text: 'h-6 px-1.5 text-sm', status: 'px-1.5 text-xs', list: 'h-56 w-24', listWidth: 'w-24' },
  md: { trigger: 'size-6 [&_svg]:size-4', navHeight: 'h-8', title: 'text-base', text: 'h-7 px-2 text-sm', status: 'px-2 text-sm', list: 'h-64 w-28', listWidth: 'w-28' },
  lg: { trigger: 'size-7 [&_svg]:size-4.5', navHeight: 'h-9', title: 'text-base', text: 'h-8 px-2.5 text-base', status: 'px-2.5 text-sm', list: 'h-72 w-32', listWidth: 'w-32' },
}

/**
 * The field's button, which opens the picker.
 */
const TRIGGER = tm('flex shrink-0 items-center justify-center', GHOST, 'focus-visible:outline-offset-0')

/**
 * The Today, Now and Clear buttons.
 */
const TEXT_BUTTON = tm('inline-flex items-center font-medium', GHOST, 'text-foreground-primary')

//#endregion

//#region Styles

/**
 * The field, with the same look, sizes and focus as `Input`.
 */
const styles = cva(
  [
    'relative flex w-full items-center gap-2 border [&_svg]:shrink-0',
    // 150ms in on hover, 120ms out; the focus ring comes in with the border
    'transition-[background-color,border-color,box-shadow] duration-120 hover:duration-150',
    // focus (or an open picker): the border takes the state colour and a soft 3px ring grows around it
    'has-focus-visible:ring-3 has-[input:focus]:ring-3 data-open:ring-3',
    // invalid wins over every state
    'data-invalid:border-error data-invalid:ring-error/20 data-invalid:has-[input:focus]:border-error',
    'data-disabled:cursor-not-allowed data-disabled:opacity-60',
  ],
  {
    variants: {
      variant: {
        outline: 'bg-field-background shadow-xs',
        filled: 'bg-surface-secondary hover:bg-field-hover has-[input:focus]:bg-field-focus data-open:bg-field-focus',
      },
      // `state` colours the border while focused; `success`, `warning` and `info` also colour it at rest
      state: { default: null, brand: null, error: null, success: null, warning: null, info: null },
      size: {
        sm: 'h-7 ps-2 text-sm',
        md: 'h-8 ps-2.5 text-base',
        lg: 'h-9 ps-3 text-base',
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
      // a neutral field: a grey border that darkens on hover (outline), or none at all (filled)
      { variant: 'outline', state: ['default', 'brand'], class: 'border-separator-tertiary hover:not-data-invalid:not-has-[input:focus]:not-data-open:border-foreground-muted' },
      { variant: 'filled', state: ['default', 'brand'], class: 'border-transparent' },
      // ─── state: default (dark in light mode, light in dark mode) ──────────────
      { state: 'default', class: 'has-[input:focus]:border-eclipse data-open:border-eclipse ring-eclipse/15 dark:has-[input:focus]:border-snow dark:data-open:border-snow dark:ring-snow/20' },
      // ─── state: brand ─────────────────────────────────────────────────────────
      { state: 'brand', class: 'has-[input:focus]:border-brand data-open:border-brand ring-brand/20' },
      // ─── states that also colour the resting border ───────────────────────────
      { state: 'error', class: 'border-error hover:not-has-[input:focus]:border-error-hover ring-error/20' },
      { state: 'success', class: 'border-success hover:not-data-invalid:not-has-[input:focus]:border-success-hover ring-success/20' },
      { state: 'warning', class: 'border-warning hover:not-data-invalid:not-has-[input:focus]:border-warning-hover ring-warning/20' },
      { state: 'info', class: 'border-info hover:not-data-invalid:not-has-[input:focus]:border-info-hover ring-info/20' },
    ],
    defaultVariants: { variant: 'outline', state: 'default', size: 'md', radius: 'sm' },
  }
)

/**
 * The picker: the popover of `Select`, sized by the field.
 */
const popover = cva(
  [
    'fixed inset-auto m-0 border border-border bg-surface text-foreground-primary shadow-lg',
    // in: a 4px slide toward its place and a fade, 150ms; out: a fade, 100ms
    'opacity-100 transition-[opacity,translate,display,overlay] transition-discrete duration-100 open:duration-150',
    'starting:open:opacity-0 starting:open:data-[side=bottom]:-translate-y-1 starting:open:data-[side=top]:translate-y-1 not-open:opacity-0',
    'motion-reduce:transition-none',
  ],
  {
    variants: {
      size: { sm: 'p-2', md: 'p-2.5', lg: 'p-3' },
      // one step rounder than the days inside it
      radius: { none: 'rounded-none', sm: 'rounded-md', md: 'rounded-lg', lg: 'rounded-xl', rounded: 'rounded-xl' },
    },
    defaultVariants: { size: 'md', radius: 'sm' },
  }
)

/**
 * One time in the list.
 * A row as tall as a day, filled like one when picked.
 */
const slot = cva([...CELL, 'w-full shrink-0 px-2'], {
  variants: {
    state: FILL,
    size: { sm: 'h-7 text-sm', md: 'h-8 text-sm', lg: 'h-9 text-base' },
    radius: { none: 'rounded-none', sm: 'rounded-xs', md: 'rounded-sm', lg: 'rounded-md', rounded: 'rounded-full' },
  },
  defaultVariants: { state: 'default', size: 'md', radius: 'sm' },
})

//#endregion

//#region Helpers

/**
 * Finds the time now, where the person is.
 *
 * @returns The time, as `14:30`.
 */
const nowTime = () => {
  const n = new Date()
  return `${pad(n.getHours())}:${pad(n.getMinutes())}`
}

/**
 * Lists the day's times: 00:00, 00:30, 01:00…
 *
 * @param step The minutes between them.
 * @returns The times, from midnight on.
 */
const timesEvery = (step: number) => {
  const every = clamp(Math.round(step), 1, 720)
  return Array.from({ length: Math.ceil(1440 / every) }, (_, i) => `${pad(Math.floor((i * every) / 60))}:${pad((i * every) % 60)}`)
}

/**
 * Counts a time's minutes since midnight.
 *
 * @param t The time, as `14:30`.
 * @returns The minutes.
 */
const minutesOf = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))

/**
 * Finds the time in the list closest to another.
 * A typed 14:37 opens the list at 14:30.
 *
 * @param slots The list's times.
 * @param t The time to look for.
 * @returns The closest time in the list.
 */
const nearest = (slots: string[], t: string) => slots.reduce((best, s) => (Math.abs(minutesOf(s) - minutesOf(t)) < Math.abs(minutesOf(best) - minutesOf(t)) ? s : best), slots[0])

/**
 * Drops the invisible direction marks that Arabic, Persian and Hebrew dates carry.
 * In a field they would turn a typed `18/12/2026` around, to be shown as `2026/12/18`.
 *
 * @param s The formatted date.
 * @returns The same date, laid out as when it is typed.
 */
const unmarked = (s: string) => s.replace(/[\u200e\u200f\u061c]/g, '')

/**
 * Prepares the locale's formats for the fields, their typed patterns, and readers for them.
 *
 * @param locale A BCP 47 locale.
 * @returns The patterns, the formatters, and the readers `parse` and `parseTime`, which give `undefined` for text they can't read.
 */
function formats(locale: string) {
  const at = (options: Intl.DateTimeFormatOptions) => {
    const f = new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' })
    return (iso: string) => plain(f.format(toDate(iso)))
  }
  const numeric = new Intl.DateTimeFormat(locale, { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'UTC', numberingSystem: 'latn' })
  const parts = numeric.formatToParts(new Date(Date.UTC(2026, 11, 31)))
  const order = parts.filter((p) => p.type === 'year' || p.type === 'month' || p.type === 'day').map((p) => p.type)
  const pattern = parts
    .map((p) =>
      p.type === 'year' ? 'YYYY'
      : p.type === 'month' ? 'MM'
      : p.type === 'day' ? 'DD'
      : unmarked(p.value)
    )
    .join('')

  // three numbers in the locale's order (any separators), or an ISO date; a two-digit year is 20xx
  const parse = (text: string) => {
    const t = latinDigits(text).trim()
    const iso = /^\d{4}-\d{1,2}-\d{1,2}$/.test(t)
    const nums = t.match(/\d+/g)
    if (!nums || nums.length !== 3) return undefined
    const get = (k: string) => nums[(iso ? ['year', 'month', 'day'] : order).indexOf(k)]
    const ys = get('year')
    if (ys.length !== 4 && ys.length !== 2) return undefined
    const y = ys.length === 2 ? 2000 + Number(ys) : Number(ys)
    const m = Number(get('month'))
    const d = Number(get('day'))
    if (y < 1000 || m < 1 || m > 12 || d < 1 || d > new Date(Date.UTC(y, m, 0)).getUTCDate()) return undefined
    return `${y}-${pad(m)}-${pad(d)}`
  }

  // times: the locale's clock (12 or 24 hours) and its words for AM and PM
  const clock = new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit', timeZone: 'UTC', numberingSystem: 'latn' })
  const h12 = (clock.resolvedOptions().hourCycle ?? 'h23').startsWith('h1')
  const moment = (h: number, m: number) => new Date(Date.UTC(2000, 0, 1, h, m))
  const period = (h: number) => plain(clock.formatToParts(moment(h, 0)).find((p) => p.type === 'dayPeriod')?.value ?? '')
  const squash = (s: string) => s.toLowerCase().replace(/[\s.]/g, '')
  const am = ['a', 'am', squash(period(1))].filter(Boolean)
  const pm = ['p', 'pm', squash(period(13))].filter(Boolean)
  const timePattern = clock
    .formatToParts(moment(13, 5))
    .map((p) =>
      p.type === 'hour' ?
        h12 ? 'hh'
        : 'HH'
      : p.type === 'minute' ? 'mm'
      : p.type === 'dayPeriod' ? period(1)
      : plain(p.value)
    )
    .join('')

  // 14:30, 14.30, 14h30, 1430, 2:30 pm, 2pm: any clock, whatever the locale's
  const parseTime = (text: string) => {
    const m = /^(\d{1,2})(?:[:.h]?(\d{2}))?\s*(.*)$/.exec(latinDigits(text).trim().toLowerCase())
    if (!m) return undefined
    let h = Number(m[1])
    const minutes = m[2] ? Number(m[2]) : 0
    const suffix = squash(m[3])
    const isAm = am.includes(suffix)
    const isPm = pm.includes(suffix)
    if (suffix && !isAm && !isPm) return undefined
    if (suffix) {
      if (h < 1 || h > 12) return undefined
      h = (h % 12) + (isPm ? 12 : 0)
    } else if (h > 23) return undefined
    if (minutes > 59) return undefined
    return `${pad(h)}:${pad(minutes)}`
  }

  return {
    pattern,
    parse,
    timePattern,
    parseTime,
    short: (iso: string) => unmarked(plain(numeric.format(toDate(iso)))),
    time: (t: string) => plain(clock.format(moment(Number(t.slice(0, 2)), Number(t.slice(3, 5))))),
    long: at({ dateStyle: 'long' }),
  }
}

/**
 * The button's icon, for a date.
 *
 * @returns The icon.
 */
const CalendarIcon = () => (
  <svg viewBox='0 0 16 16' fill='none' stroke='currentColor' strokeWidth='1.5' strokeLinecap='round' strokeLinejoin='round' aria-hidden='true'>
    <rect x='2.25' y='3.25' width='11.5' height='10.5' rx='1.5' />
    <path d='M2.25 6.75h11.5M5.25 1.75v3M10.75 1.75v3' />
  </svg>
)

/**
 * The button's icon, for a time.
 *
 * @returns The icon.
 */
const ClockIcon = () => (
  <svg viewBox='0 0 16 16' fill='none' stroke='currentColor' strokeWidth='1.5' strokeLinecap='round' strokeLinejoin='round' aria-hidden='true'>
    <circle cx='8' cy='8' r='6' />
    <path d='M8 4.75V8l2 1.5' />
  </svg>
)

//#endregion
