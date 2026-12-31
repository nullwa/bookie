'use client'

import { type ChangeEvent, type ClipboardEvent, type DragEvent, type FC, type FormEvent, type KeyboardEvent, type ReactNode, useEffect, useId, useRef, useState } from 'react'
import { Button } from './button'
import { FieldMessage, messageId } from './field-message'
import { Label } from './label'
import { useRadius, useSize } from '../utils/theme'
import { tm, cva, type VariantProps } from '../utils/tw-merge'

//#region Component

/**
 * // core/ui/file-upload.tsx
 * Figma source: → File upload;
 *
 * A file field, built like Input: a label, the field (a dropzone), and a hint or an error under it.
 * Drop files on it, click it (or press Enter or Space) to browse, or paste files while it has focus.
 * Each file gets a row: a preview or a type icon, its name and size, then its progress, a check when it's done,
 * or a reason when it can't be used.
 *
 * Files are checked against `accept`, `maxSize` and `maxFiles` as they arrive; a file that fails stays listed
 * with the reason, so the person sees what happened, and is never uploaded. Give `action` (a URL or a server action)
 * or `onUpload` to upload each good file as it's added; without them, the files are only collected, and with `name`
 * they're sent with the form like a plain `<input type='file'>`. `required` blocks the form until a good file is in.
 *
 * @param props The texts, the rules files must pass, the list, how to upload, and the look.
 * @returns The label, the dropzone, the hint or error under it, and the files.
 */
const FileUpload: FC<Props> = ({
  label,
  labels: labelsProp,
  description,
  error,
  placeholder,
  hint,
  variant,
  state,
  size,
  radius,
  id,
  name,
  accept,
  multiple = true,
  maxSize,
  maxFiles,
  required,
  disabled,
  value,
  defaultValue,
  onChange,
  action,
  onUpload,
  className,
  ...aria
}) => {
  size = useSize(size)
  radius = useRadius(radius, 'lg')
  const autoId = useId()
  const inputId = id ?? autoId
  const labelId = `${inputId}-label`
  const placeholderId = `${inputId}-placeholder`
  const t = { ...LABELS, ...labelsProp }
  const hintId = `${inputId}-hint`

  const inputRef = useRef<HTMLInputElement>(null)
  const zoneRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLUListElement>(null)

  // the list: controlled through `value`, or kept here
  const [own, setOwn] = useState<FileUploadItem[]>(defaultValue ?? [])
  const items = value ?? own
  const latest = useRef(items)
  latest.current = items
  const commit = (next: FileUploadItem[]) => {
    latest.current = next
    if (value === undefined) setOwn(next)
    onChange?.(next)
  }

  // upload progress, per file id
  const [uploads, setUploads] = useState<Record<string, Upload>>({})
  const controllers = useRef(new Map<string, AbortController>())
  const patch = (key: string, next: Partial<Upload>) => setUploads((all) => ({ ...all, [key]: { ...(all[key] ?? { status: 'uploading' }), ...next } }))

  // rows on their way out: they fold away before they leave the list
  const [leaving, setLeaving] = useState<Set<string>>(new Set())
  const [dragging, setDragging] = useState(false)
  const depth = useRef(0)
  // what the live region says: added, uploaded, failed, removed
  const [announcement, setAnnouncement] = useState('')
  // the browser's message for `required`, shown once the form was submitted, gone as soon as a good file is in
  const [message, setMessage] = useState<string>()

  // `onUpload` wins; else `action` posts each file, like a form's action
  const upload = onUpload ?? (action ? (file: File, helpers: UploadHelpers) => send(action, name ?? 'file', file, helpers) : undefined)

  // abort everything still running when the component goes
  useEffect(() => () => controllers.current.forEach((c) => c.abort()), [])

  // the hidden input carries the good files: `required` sees them, and with `name` a plain form submit sends them
  useEffect(() => {
    const input = inputRef.current
    if (!input || typeof DataTransfer === 'undefined') return
    const transfer = new DataTransfer()
    for (const item of items) if (!item.error) transfer.items.add(item.file)
    input.files = transfer.files
    if (transfer.files.length) setMessage(undefined)
  }, [items])

  // a form reset empties the list and clears the message, as it empties a file input
  useEffect(() => {
    const form = inputRef.current?.form
    if (!form) return
    const reset = () => {
      controllers.current.forEach((c) => c.abort())
      controllers.current.clear()
      setMessage(undefined)
      setUploads({})
      commit([])
    }
    form.addEventListener('reset', reset)
    return () => form.removeEventListener('reset', reset)
  })

  const start = (item: FileUploadItem) => {
    if (!upload) return
    controllers.current.get(item.id)?.abort()
    const controller = new AbortController()
    controllers.current.set(item.id, controller)
    // progress stays unknown until the upload reports some
    setUploads((all) => ({ ...all, [item.id]: { status: 'uploading' } }))

    let reported = 0
    const onProgress = (percent: number) => {
      if (controller.signal.aborted) return
      // clamped, and never backwards
      reported = Math.max(reported, Math.min(100, Math.max(0, percent)))
      patch(item.id, { progress: reported })
    }

    upload(item.file, { onProgress, signal: controller.signal }).then(
      () => {
        if (controller.signal.aborted) return
        controllers.current.delete(item.id)
        patch(item.id, { status: 'done', progress: 100 })
        setAnnouncement(`${item.file.name} uploaded.`)
      },
      () => {
        if (controller.signal.aborted) return
        controllers.current.delete(item.id)
        patch(item.id, { status: 'failed' })
        setAnnouncement(`${item.file.name} could not be uploaded.`)
      }
    )
  }

  const add = (list: FileList | File[] | null) => {
    if (disabled || !list?.length) return
    const incoming = multiple ? [...list] : [...list].slice(0, 1)

    // one file at a time: the new one replaces the old, and anything running stops
    const kept = multiple ? latest.current : []
    if (!multiple) {
      controllers.current.forEach((c) => c.abort())
      controllers.current.clear()
    }

    let room = maxFiles ? maxFiles - kept.filter((item) => !item.error).length : Infinity
    const added = incoming.map((file): FileUploadItem => {
      const reason =
        !matches(file, accept) ? t.wrongType
        : maxSize && file.size > maxSize ? t.tooLarge(formatSize(maxSize))
        : room <= 0 ? t.tooMany(maxFiles!)
        : undefined
      if (!reason) room--
      return { id: `${file.name}-${file.lastModified}-${++counter}`, file, error: reason }
    })

    commit([...kept, ...added])
    added.filter((item) => !item.error).forEach(start)

    const good = added.filter((item) => !item.error).length
    const bad = added.length - good
    setAnnouncement([good && `${good} file${good === 1 ? '' : 's'} added.`, bad && `${bad} file${bad === 1 ? '' : 's'} can’t be used.`].filter(Boolean).join(' '))
  }

  const remove = (item: FileUploadItem) => {
    controllers.current.get(item.id)?.abort()
    controllers.current.delete(item.id)

    // focus moves to the next row's ×, else the previous one's, else the dropzone, so the keyboard keeps its place
    const buttons = [...(listRef.current?.querySelectorAll<HTMLButtonElement>('[data-remove]:not([data-leaving] *)') ?? [])]
    const at = buttons.findIndex((b) => b.dataset.remove === item.id)
    ;(buttons[at + 1] ?? buttons[at - 1] ?? zoneRef.current)?.focus({ preventScroll: true })

    setAnnouncement(`${item.file.name} removed.`)
    setLeaving((all) => new Set(all).add(item.id))
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    window.setTimeout(
      () => {
        setLeaving((all) => {
          const next = new Set(all)
          next.delete(item.id)
          return next
        })
        commit(latest.current.filter((i) => i.id !== item.id))
        setUploads(({ [item.id]: _, ...rest }) => rest)
      },
      reduce ? 0 : 200
    )
  }

  // ─── the dropzone ─────────────────────────────────────────────────────────────
  const browse = () => !disabled && inputRef.current?.click()

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Enter' && e.key !== ' ') return
    e.preventDefault()
    browse()
  }

  // a depth count, so moving over the dropzone's own children doesn't flicker the highlight
  const handleDragEnter = (e: DragEvent<HTMLDivElement>) => {
    if (disabled || !e.dataTransfer.types.includes('Files')) return
    e.preventDefault()
    depth.current++
    setDragging(true)
  }
  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    if (disabled || !e.dataTransfer.types.includes('Files')) return
    e.preventDefault()
    e.dataTransfer.dropEffect = 'copy'
  }
  const handleDragLeave = () => {
    depth.current = Math.max(0, depth.current - 1)
    if (depth.current === 0) setDragging(false)
  }
  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    if (disabled) return
    e.preventDefault()
    depth.current = 0
    setDragging(false)
    add(e.dataTransfer.files)
  }
  // pasting a screenshot or copied files, while the dropzone has focus
  const handlePaste = (e: ClipboardEvent<HTMLDivElement>) => {
    if (!e.clipboardData.files.length) return
    e.preventDefault()
    add(e.clipboardData.files)
  }

  // the effect above puts the list back into the input after each pick
  const handleChange = (e: ChangeEvent<HTMLInputElement>) => add(e.target.files)

  const handleInvalid = (e: FormEvent<HTMLInputElement>) => {
    // show our message instead of the browser's bubble, and focus the dropzone if it's the first field to fix
    e.preventDefault()
    const el = e.currentTarget
    setMessage(el.validationMessage)
    if (el.form?.querySelector(':invalid') === el) zoneRef.current?.focus()
  }

  const part = PARTS[size ?? 'md']
  const headline = dragging ? t.release : (placeholder ?? (multiple ? t.dropMany : t.drop))
  const shown = error ?? message

  return (
    <div data-slot='file-upload' className={tm('flex w-full min-w-0 flex-col gap-1.5', className)}>
      {label && (
        <Label id={labelId} htmlFor={inputId} size={size} required={required} disabled={disabled}>
          {label}
        </Label>
      )}

      <div
        ref={zoneRef}
        role='button'
        tabIndex={disabled ? -1 : 0}
        aria-disabled={disabled || undefined}
        aria-label={aria['aria-label']}
        aria-labelledby={[label ? labelId : aria['aria-labelledby'], !aria['aria-label'] && placeholderId].filter(Boolean).join(' ') || undefined}
        aria-describedby={[hint && hintId, messageId(inputId, { description, error: shown }), aria['aria-describedby']].filter(Boolean).join(' ') || undefined}
        data-dragging={dragging || undefined}
        data-invalid={shown ? true : undefined}
        data-disabled={disabled || undefined}
        onClick={browse}
        onKeyDown={handleKeyDown}
        onPaste={handlePaste}
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={zone({ variant, state, size, radius })}>
        <span aria-hidden='true' className={tm(ZONE_ICON, part.zoneIcon)}>
          <UploadIcon />
        </span>

        {/* the key remounts the headline when it changes, so the new words slide in */}
        <span className='flex min-w-0 flex-1 flex-col'>
          <span key={headline as string} id={placeholderId} className={tm('font-medium text-field-foreground', SWAP)}>
            {headline}
          </span>
          {hint && (
            <span id={hintId} className='text-foreground-muted wrap-anywhere'>
              {hint}
            </span>
          )}
        </span>

        {/* a cue, not a second button: the whole dropzone is the button */}
        <span aria-hidden='true' className={tm(CUE, part.cue, corner({ radius }))}>
          Browse
        </span>

        {/* the real input: the label's target, the form's value and its `required` check; the dropzone stands in for it */}
        <input
          ref={inputRef}
          id={inputId}
          type='file'
          name={name}
          accept={accept}
          multiple={multiple}
          required={required}
          disabled={disabled}
          tabIndex={-1}
          aria-hidden='true'
          onChange={handleChange}
          onInvalid={handleInvalid}
          onClick={(e) => e.stopPropagation()}
          className='sr-only'
        />
      </div>

      <FieldMessage fieldId={inputId} description={description} error={shown} />

      <ul ref={listRef} aria-label={t.list} hidden={items.length === 0} className='flex flex-col'>
        {items.map((item) => (
          <Row key={item.id} item={item} upload={uploads[item.id]} leaving={leaving.has(item.id)} retry={upload ? () => start(item) : undefined} remove={() => remove(item)} t={t} state={state} size={size} radius={radius} />
        ))}
      </ul>

      {/* read out, never shown: what just happened to the list */}
      <span aria-live='polite' aria-atomic='true' className='sr-only'>
        {announcement}
      </span>
    </div>
  )
}
FileUpload.displayName = 'FileUpload'
export { FileUpload }

//#endregion

//#region File row

/**
 * One file in the list.
 * Its preview or icon, name, size and status, the progress bar, and the buttons to retry and remove it.
 *
 * @param props The file, its upload, what the buttons do, and the look.
 * @returns The row.
 */
const Row: FC<RowProps> = ({ item, upload, leaving, retry, remove, t, state, size, radius }) => {
  const part = PARTS[size ?? 'md']
  const { file, error } = item
  const status = error ? 'invalid' : (upload?.status ?? 'ready')
  const progress = Math.round(upload?.progress ?? 0)
  // a server action can't report progress: the bar pulses instead of filling
  const known = upload?.progress !== undefined
  const meta =
    status === 'uploading' ?
      known ? t.uploadingPercent(progress)
      : t.uploading
    : status === 'done' ? t.uploaded
    : status === 'failed' ? t.failed
    : undefined

  return (
    // the grid folds the row open as it arrives and shut as it leaves, so the rows below slide
    <li
      data-leaving={leaving || undefined}
      className={tm(
        'grid grid-rows-[1fr] pt-1.5 motion-safe:transition-[grid-template-rows,opacity,padding] motion-safe:duration-200 motion-safe:ease-out motion-safe:starting:grid-rows-[0fr] motion-safe:starting:pt-0 motion-safe:starting:opacity-0',
        leaving && 'grid-rows-[0fr] pt-0 opacity-0 motion-safe:ease-in'
      )}>
      <div className={tm('min-h-0', leaving && 'overflow-hidden')}>
        <div data-status={status} className={tm(row({ size, radius }), status === 'invalid' || status === 'failed' ? 'border-error/40' : null)}>
          <Thumb file={file} broken={status === 'invalid' || status === 'failed'} className={tm(part.thumb, corner({ radius }))} />

          <div className='min-w-0 flex-1'>
            <p title={file.name} className='truncate font-medium text-foreground-primary'>
              {file.name}
            </p>
            <p className={tm('flex min-w-0 items-center tabular-nums', part.meta)}>
              <span className='shrink-0 text-foreground-muted'>{formatSize(file.size)}</span>
              {(meta || error) && (
                <>
                  <span aria-hidden='true' className='px-1.5 text-foreground-muted'>
                    ·
                  </span>
                  {/* the key slides each new status in */}
                  <span key={error ?? status} className={tm('truncate', error || status === 'failed' ? 'text-error-alt-foreground' : 'text-foreground-muted', SWAP)}>
                    {error ?? meta}
                  </span>
                </>
              )}
            </p>

            {/* the bar stays while uploading, then folds away a moment after it's full */}
            {upload && (
              <div
                className={tm(
                  'grid motion-safe:transition-[grid-template-rows,opacity] motion-safe:duration-200 motion-safe:ease-out',
                  status === 'uploading' ? 'grid-rows-[1fr]' : tm('grid-rows-[0fr] opacity-0', status === 'done' && 'motion-safe:delay-300')
                )}>
                <div className='min-h-0 overflow-hidden'>
                  <div
                    role='progressbar'
                    aria-label={t.uploadingFile(file.name)}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={known ? progress : undefined}
                    className={tm('relative mt-1.5 mb-0.5 overflow-hidden bg-separator-secondary', part.track, corner({ radius }))}>
                    {known || status !== 'uploading' ?
                      <div className={tm('absolute inset-y-0 inset-s-0 motion-safe:transition-[width] motion-safe:duration-300 motion-safe:ease-out', fill({ state }))} style={{ width: `${known ? progress : 100}%` }} />
                    : <div className={tm('absolute inset-0 opacity-60 motion-safe:animate-pulse', fill({ state }))} />}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* done: a check that draws itself; failed: try again */}
          {status === 'done' && (
            <span className={tm('grid shrink-0 place-items-center text-success-alt-foreground', part.done)}>
              <svg viewBox='0 0 16 16' fill='none' stroke='currentColor' strokeWidth='1.75' strokeLinecap='round' strokeLinejoin='round' aria-hidden='true'>
                <path d='m3.5 8.5 3 3 6-7' pathLength={1} className='[stroke-dasharray:1] motion-safe:transition-[stroke-dashoffset] motion-safe:delay-100 motion-safe:duration-300 motion-safe:ease-out motion-safe:starting:[stroke-dashoffset:1]' />
              </svg>
            </span>
          )}
          {status === 'failed' && retry && (
            <Button
              aria-label={t.retry(file.name)}
              onClick={retry}
              variant='ghost'
              state='neutral'
              size={part.button}
              prefix={
                <svg viewBox='0 0 16 16' fill='none' stroke='currentColor' strokeWidth='1.5' strokeLinecap='round' strokeLinejoin='round' aria-hidden='true'>
                  <path d='M13.25 8A5.25 5.25 0 1 1 11.5 4.1' />
                  <path d='M13.25 2.75V5.5H10.5' />
                </svg>
              }
              className={tm(ICON_BUTTON, part.action, corner({ radius }))}
            />
          )}

          <Button
            data-remove={item.id}
            aria-label={t.remove(file.name)}
            onClick={remove}
            variant='ghost'
            state='neutral'
            size={part.button}
            prefix={
              <svg viewBox='0 0 16 16' fill='none' stroke='currentColor' strokeWidth='1.5' strokeLinecap='round' aria-hidden='true'>
                <path d='m4.5 4.5 7 7m0-7-7 7' />
              </svg>
            }
            className={tm(ICON_BUTTON, part.action, corner({ radius }))}
          />
        </div>
      </div>
    </li>
  )
}

/**
 * The picture at the start of a row.
 * An image shows itself; anything else shows an icon for its kind.
 *
 * @param props The file, whether it is `broken` (`true` for one that can't be used or failed, which shows its icon in the error colour; `false` for the rest), and extra classes.
 * @returns The preview or the icon.
 */
const Thumb: FC<{ file: File; broken: boolean; className?: string }> = ({ file, broken, className }) => {
  const image = !broken && file.type.startsWith('image/')
  const [src, setSrc] = useState<string>()

  // a preview URL for the row's life, released when it goes
  useEffect(() => {
    if (!image) return
    const url = URL.createObjectURL(file)
    setSrc(url)
    return () => URL.revokeObjectURL(url)
  }, [file, image])

  return (
    <span aria-hidden='true' className={tm('grid shrink-0 place-items-center overflow-hidden [&_svg]:size-4', broken ? 'bg-error-alt text-error-alt-foreground' : 'bg-surface-secondary text-foreground-muted', className)}>
      {image && src ?
        <img src={src} alt='' className='size-full object-cover' />
      : <KindIcon file={file} />}
    </span>
  )
}

//#endregion

//#region Types

/**
 * One file in the list.
 */
export type FileUploadItem = {
  /**
   * A unique id for the row.
   */
  id: string
  /**
   * The file itself.
   */
  file: File
  /**
   * Why the file can't be used; it stays listed, and is never uploaded.
   */
  error?: string
}

/**
 * What `onUpload` gets along with the file.
 */
type UploadHelpers = {
  /**
   * Report progress, from 0 to 100.
   */
  onProgress: (percent: number) => void
  /**
   * Aborted when the file is removed, replaced, or the component goes.
   */
  signal: AbortSignal
}

/**
 * The file field's props.
 * Without a `label` it needs an `aria-label` or an `aria-labelledby`.
 */
type Props = VariantProps<typeof zone> & {
  /**
   * A hint under the field, such as what's allowed: "PDF or PNG, up to 10 MB"; an error takes its place while there is one.
   */
  'description'?: string
  /**
   * An error from outside, such as the server's "The file is damaged"; shown and announced at once.
   */
  'error'?: string
  /**
   * The dropzone's words, as an input's placeholder: "Drop files here" by default.
   */
  'placeholder'?: string
  /**
   * The words shown or read out by screen readers; pass the ones to change, such as a translation.
   */
  'labels'?: Partial<typeof LABELS>
  /**
   * A short line inside the dropzone, under its words: "or click to browse", "PNG, JPG or PDF".
   */
  'hint'?: string
  /**
   * The hidden file input's id, which the label points at.
   */
  'id'?: string
  /**
   * Like the input's: ".pdf,image/*,application/zip".
   */
  'accept'?: string
  /**
   * More than one file; `false` keeps one, a new pick replaces it. Default `true`.
   */
  'multiple'?: boolean
  /**
   * The largest file, in bytes.
   */
  'maxSize'?: number
  /**
   * The most good files the list holds.
   */
  'maxFiles'?: number
  /**
   * Sends the good files with the form, like `<input type='file' name>`; also the field name `action` posts under.
   */
  'name'?: string
  /**
   * Blocks the form's submit until a good file is in, with the message under the field.
   */
  'required'?: boolean
  /**
   * Dims the field and stops it from being used.
   */
  'disabled'?: boolean
  /**
   * The list, controlled.
   */
  'value'?: FileUploadItem[]
  /**
   * The list to start with, uncontrolled.
   */
  'defaultValue'?: FileUploadItem[]
  /**
   * The whole next list, on every add and remove (files that can't be used included, with their `error`).
   */
  'onChange'?: (items: FileUploadItem[]) => void
  /**
   * Uploads each good file as it's added, like a form's action: a URL gets a POST with real progress, a server action gets the FormData.
   */
  'action'?: string | ((data: FormData) => Promise<unknown>)
  /**
   * Uploads one good file your way, in place of `action`: resolve when it's done, reject when it fails.
   */
  'onUpload'?: (file: File, helpers: UploadHelpers) => Promise<void>
  /**
   * The name for screen readers, when no `label` is shown.
   */
  'aria-label'?: string
  /**
   * The id of the element that names the field, when no `label` is shown.
   */
  'aria-labelledby'?: string
  /**
   * The ids of more text to read out with the field.
   */
  'aria-describedby'?: string
  /**
   * Extra classes for the root element.
   */
  'className'?: string
} & ({ label: string } | { 'label'?: undefined; 'aria-label': string } | { 'label'?: undefined; 'aria-labelledby': string })

/**
 * How far one file's upload has come.
 * Without a `progress`, nothing was reported yet.
 */
type Upload = { status: 'uploading' | 'done' | 'failed'; progress?: number }

/**
 * The props of {@link Row}.
 */
type RowProps = Pick<Props, 'state' | 'size' | 'radius'> & {
  /**
   * The words to show and read out.
   */
  t: typeof LABELS
  /**
   * The file and its error.
   */
  item: FileUploadItem
  /**
   * Its upload, once one has started.
   */
  upload?: Upload
  /**
   * `true` while the row folds away, `false` otherwise.
   */
  leaving: boolean
  /**
   * Uploads the file again; left out when there is no upload.
   */
  retry?: () => void
  /**
   * Takes the file off the list.
   */
  remove: () => void
}

//#endregion

//#region Constants

/**
 * The words shown and read out, in English.
 * Pass `labels` to translate them.
 */
const LABELS = {
  /**
   * The dropzone's words when it takes one file.
   */
  drop: 'Drop a file here',
  /**
   * The dropzone's words when it takes several.
   */
  dropMany: 'Drop files here',
  /**
   * The dropzone's words while files hover over it.
   */
  release: 'Release to add',
  /**
   * The list's name.
   */
  list: 'Selected files',
  /**
   * The reason for a file `accept` doesn't allow.
   */
  wrongType: 'This file type isn’t accepted.',
  /**
   * The reason for a file over `maxSize`.
   */
  tooLarge: (max: string) => `Larger than ${max}.`,
  /**
   * The reason for a file past `maxFiles`.
   */
  tooMany: (max: number) => `You can add up to ${max} file${max === 1 ? '' : 's'}.`,
  /**
   * The status before any progress is known.
   */
  uploading: 'Uploading…',
  /**
   * The status with a known progress.
   */
  uploadingPercent: (percent: number) => `Uploading ${percent}%`,
  /**
   * The progress bar's name.
   */
  uploadingFile: (name: string) => `Uploading ${name}`,
  /**
   * The status once the file is in.
   */
  uploaded: 'Uploaded',
  /**
   * The status after a failed upload.
   */
  failed: 'Upload failed',
  /**
   * The retry button's name.
   */
  retry: (name: string) => `Retry ${name}`,
  /**
   * The remove button's name.
   */
  remove: (name: string) => `Remove ${name}`,
}

/**
 * The sizes of the parts inside, per field size.
 * The remove and retry buttons are 24, 28 and 32px: `button` is Button's size, `action` what differs from it. `done` is the
 * check's box, as big as they are.
 */
const PARTS = {
  sm: { text: 'text-sm', zoneIcon: '[&_svg]:size-4', cue: 'h-6 px-1.5 text-sm', thumb: 'size-8', meta: 'text-xs', track: 'h-1', done: 'size-6 [&_svg]:size-3.5', button: 'sm', action: 'data-[onlyicon=true]:size-6' },
  md: { text: 'text-base', zoneIcon: '[&_svg]:size-5', cue: 'h-7 px-2 text-sm', thumb: 'size-9', meta: 'text-sm', track: 'h-1', done: 'size-7 [&_svg]:size-4', button: 'sm', action: '[&_svg]:size-4' },
  lg: { text: 'text-base', zoneIcon: '[&_svg]:size-6', cue: 'h-8 px-2.5 text-base', thumb: 'size-10', meta: 'text-sm', track: 'h-1.5', done: 'size-8 [&_svg]:size-4.5', button: 'md', action: '[&_svg]:size-4.5' },
} as const

//#endregion

//#region Styles

/**
 * The upload arrow.
 * It lifts 2px while files hover over the dropzone.
 */
const ZONE_ICON =
  'grid shrink-0 place-items-center text-foreground-muted transition-[color,translate] duration-150 ease-out group-hover/zone:text-foreground-primary group-data-dragging/zone:-translate-y-0.5 group-data-dragging/zone:text-current motion-reduce:transition-none'

/**
 * The "Browse" cue.
 * It looks like a small outline Button, and darkens with the dropzone's hover.
 */
const CUE = 'inline-flex shrink-0 items-center border border-border bg-surface font-medium text-foreground-primary shadow-xs transition-colors duration-120 group-hover/zone:bg-surface-secondary group-data-disabled/zone:hidden'

/**
 * New words fade in and settle 2px down.
 */
const SWAP = 'motion-safe:transition-[opacity,translate] motion-safe:duration-200 motion-safe:ease-out motion-safe:starting:-translate-y-0.5 motion-safe:starting:opacity-0'

/**
 * What the remove and retry buttons change on Button.
 * Muted until hovered or focused, with a tint that also shows on a grey row.
 */
const ICON_BUTTON = 'shrink-0 text-foreground-muted hover:bg-eclipse/10 hover:text-foreground-primary focus-visible:text-foreground-primary dark:hover:bg-snow/10'

/**
 * The dropzone.
 */
const zone = cva(
  [
    'group/zone relative flex w-full cursor-pointer items-center border border-dashed text-start outline-none',
    // 150ms in on hover, 120ms out; the focus ring comes in with the border, as on Input
    'transition-[background-color,border-color,box-shadow] duration-120 hover:duration-150 focus-visible:ring-3',
    // files over it: the border goes solid in the state colour
    'data-dragging:border-solid',
    'data-invalid:border-error data-invalid:ring-error/20',
    'data-disabled:cursor-not-allowed data-disabled:opacity-60',
  ],
  {
    variants: {
      variant: {
        outline: 'bg-field-background',
        filled: 'bg-surface-secondary hover:bg-field-hover focus-visible:bg-field-focus',
      },
      // `state` colours the border while focused and while files are over it; `success`, `warning` and `info` also colour it at rest
      state: { default: null, brand: null, error: null, success: null, warning: null, info: null },
      size: {
        sm: 'min-h-14 gap-2.5 px-3 py-2.5 text-sm',
        md: 'min-h-16 gap-3 p-3 text-base',
        lg: 'min-h-20 gap-3 p-4 text-base',
      },
      radius: { none: 'rounded-none', sm: 'rounded-sm', md: 'rounded-md', lg: 'rounded-lg' },
    },
    compoundVariants: [
      // a neutral field: a grey dashed border that darkens on hover (outline), or a quieter one (filled)
      { variant: 'outline', state: ['default', 'brand'], class: 'border-separator-tertiary hover:not-data-disabled:not-data-invalid:not-data-dragging:not-focus-visible:border-foreground-muted' },
      { variant: 'filled', state: ['default', 'brand'], class: 'border-separator-secondary' },
      // ─── states that also colour the resting border ───────────────────────────
      { state: 'error', class: 'border-error ring-error/20 hover:not-data-dragging:not-focus-visible:border-error-hover' },
      { state: 'success', class: 'border-success hover:not-data-invalid:not-data-dragging:not-focus-visible:border-success-hover' },
      { state: 'warning', class: 'border-warning hover:not-data-invalid:not-data-dragging:not-focus-visible:border-warning-hover' },
      { state: 'info', class: 'border-info hover:not-data-invalid:not-data-dragging:not-focus-visible:border-info-hover' },
      // ─── focus and drag colours, by state ─────────────────────────────────────
      {
        state: 'default',
        class:
          'ring-eclipse/15 focus-visible:not-data-invalid:border-eclipse data-dragging:border-eclipse data-dragging:bg-eclipse/5 dark:ring-snow/20 dark:focus-visible:not-data-invalid:border-snow dark:data-dragging:border-snow dark:data-dragging:bg-snow/5',
      },
      { state: 'brand', class: 'ring-brand/20 focus-visible:not-data-invalid:border-brand data-dragging:border-brand data-dragging:bg-brand-alt data-dragging:text-brand-alt-foreground' },
      { state: 'error', class: 'data-dragging:bg-error-alt data-dragging:text-error-alt-foreground' },
      { state: 'success', class: 'ring-success/20 focus-visible:not-data-invalid:border-success data-dragging:border-success data-dragging:bg-success-alt data-dragging:text-success-alt-foreground' },
      { state: 'warning', class: 'ring-warning/20 focus-visible:not-data-invalid:border-warning data-dragging:border-warning data-dragging:bg-warning-alt data-dragging:text-warning-alt-foreground' },
      { state: 'info', class: 'ring-info/20 focus-visible:not-data-invalid:border-info data-dragging:border-info data-dragging:bg-info-alt data-dragging:text-info-alt-foreground' },
    ],
    defaultVariants: { variant: 'outline', state: 'default', size: 'md', radius: 'sm' },
  }
)

/**
 * A file's row.
 * The quiet card the library uses for items.
 */
const row = cva('flex items-center border border-border bg-surface shadow-xs', {
  variants: {
    size: {
      sm: 'gap-2.5 p-2 text-sm',
      md: 'gap-3 p-2 text-base',
      lg: 'gap-3 p-2.5 text-base',
    },
    radius: { none: 'rounded-none', sm: 'rounded-sm', md: 'rounded-md', lg: 'rounded-lg' },
  },
  defaultVariants: { size: 'md', radius: 'sm' },
})

/**
 * The progress fill, in the state colour (as on Slider).
 */
const fill = cva('', {
  variants: {
    state: {
      default: 'bg-eclipse dark:bg-snow',
      brand: 'bg-brand',
      error: 'bg-error',
      success: 'bg-success',
      warning: 'bg-warning',
      info: 'bg-info',
    },
  },
  defaultVariants: { state: 'default' },
})

/**
 * Inner corners.
 * A step tighter than the outer ones, so they nest.
 */
const corner = cva('', {
  variants: { radius: { none: 'rounded-none', sm: 'rounded-xs', md: 'rounded-sm', lg: 'rounded-md' } },
  defaultVariants: { radius: 'sm' },
})

//#endregion

//#region Helpers

/**
 * Counts the files added, to keep every id unique.
 */
let counter = 0

/**
 * Checks a file against `accept`.
 * A rule such as `.ext` compares the name, `type/*` the family, and anything else the exact type.
 *
 * @param file The file.
 * @param accept The rules, separated by commas.
 * @returns `true` when a rule fits or there are none, `false` when no rule fits.
 */
function matches(file: File, accept?: string) {
  if (!accept) return true
  const name = file.name.toLowerCase()
  const type = file.type.toLowerCase()
  return accept
    .split(',')
    .map((rule) => rule.trim().toLowerCase())
    .filter(Boolean)
    .some((rule) =>
      rule.startsWith('.') ? name.endsWith(rule)
      : rule.endsWith('/*') ? type.startsWith(rule.slice(0, -1))
      : type === rule
    )
}

/**
 * Posts one file.
 * A URL goes through XHR, for its upload progress; a server action gets the FormData.
 *
 * @param action The URL or the server action.
 * @param field The name the file is posted under.
 * @param file The file.
 * @param helpers Where to report progress, and the signal that stops the upload.
 * @returns A promise that resolves once the file is in.
 * @throws An `Error` with the status, through the promise, when the server answers `400` or above.
 * @throws An `Error` saying `network`, through the promise, when the request can't be made.
 */
function send(action: NonNullable<Props['action']>, field: string, file: File, { onProgress, signal }: UploadHelpers) {
  const data = new FormData()
  data.append(field, file)
  if (typeof action !== 'string') return action(data).then(() => undefined)
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', action)
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress((e.loaded / e.total) * 100)
    xhr.onload = () => (xhr.status < 400 ? resolve() : reject(new Error(`${xhr.status}`)))
    xhr.onerror = () => reject(new Error('network'))
    signal.addEventListener('abort', () => xhr.abort())
    xhr.send(data)
  })
}

/**
 * Writes a file size for people: `512 B`, `48 KB`, `1 MB`, `2.4 MB`.
 *
 * @param bytes The size in bytes.
 * @returns The size with its unit.
 */
function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  const units = ['KB', 'MB', 'GB']
  let n = bytes / 1024
  let unit = 0
  while (n >= 1024 && unit < units.length - 1) {
    n /= 1024
    unit++
  }
  return `${n >= 10 || unit === 0 ? Math.round(n) : Number(n.toFixed(1))} ${units[unit]}`
}

/**
 * The frame the icons here are drawn in.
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
 * A cloud with an arrow going up.
 *
 * @returns The icon.
 */
const UploadIcon = () => (
  <Svg>
    <path d='M4.5 11.25H4a2.75 2.75 0 0 1-.4-5.47 4.25 4.25 0 0 1 8.3-.78A3.25 3.25 0 0 1 12 11.25h-.5' />
    <path d='M8 13.75V7.75M5.75 9.75 8 7.5l2.25 2.25' />
  </Svg>
)

/**
 * A page with a folded corner, marked for its kind.
 * Image, text, archive, audio, video, or plain.
 *
 * @param props The file.
 * @returns The icon.
 */
const KindIcon: FC<{ file: File }> = ({ file }) => {
  const type = file.type
  const name = file.name.toLowerCase()
  const mark =
    type.startsWith('image/') ? <path d='m5.5 11.5 1.75-2 1.25 1.25 1.75-2.25 1.25 3' />
    : type.startsWith('video/') ? <path d='M6.75 8v3.5L9.75 9.75z' />
    : type.startsWith('audio/') ? <path d='M7 11.25V8l3-.75v3M7 11.25a1 1 0 1 1-2 0 1 1 0 0 1 2 0Zm3-.5a1 1 0 1 1-2 0 1 1 0 0 1 2 0Z' />
    : /zip|compressed|tar|rar|7z/.test(type) || /\.(zip|gz|tgz|rar|7z)$/.test(name) ? <path d='M7.5 7h1M7.5 9h1M7.5 11h1' />
    : type.startsWith('text/') || type === 'application/pdf' || /\.(md|txt|pdf|docx?)$/.test(name) ? <path d='M5.75 8.25h4.5M5.75 10.5h4.5M5.75 12.75h2.5' />
    : null
  return (
    <Svg>
      <path d='M9.25 1.75H4.5a1.25 1.25 0 0 0-1.25 1.25v10a1.25 1.25 0 0 0 1.25 1.25h7a1.25 1.25 0 0 0 1.25-1.25V5.25z' />
      <path d='M9.25 1.75v3.5h3.5' />
      {mark}
    </Svg>
  )
}

//#endregion
