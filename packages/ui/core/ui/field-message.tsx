'use client'

import { type FC } from 'react'
import { tm } from '../utils/tw-merge'

//#region Component

/**
 * // core/ui/field-message.tsx
 * Figma source: → Field message;
 *
 * The line that goes with a field: its hint, or the error that takes the hint's place.
 * Every field of the library uses it for its `description` and `error`. Use it yourself under a field of your own, with
 * {@link messageId} for the field's `aria-describedby`. An error is announced as it appears.
 * It is 12px at every field size, also inside a checkbox's, a switch's or a radio's label.
 *
 * @param props The field's id, the hint, the error, and the look.
 * @returns The line, or `null` when there is nothing to say.
 */
const FieldMessage: FC<Props> = ({ fieldId, description, error, as: Tag = 'p', className }) => {
  const id = messageId(fieldId, { description, error })

  if (error)
    return (
      <Tag id={id} data-slot='field-message' aria-live='polite' className={tm('flex items-start gap-1 text-sm text-error-alt-foreground', className)}>
        <ErrorIcon />
        {error}
      </Tag>
    )
  if (!description) return null
  return (
    <Tag id={id} data-slot='field-message' className={tm('text-sm text-foreground-muted', className)}>
      {description}
    </Tag>
  )
}
FieldMessage.displayName = 'FieldMessage'

/**
 * Finds the id of the line that shows, for the field's `aria-describedby`.
 * The error takes the hint's place on the page, so only one of them is ever named. Call it from a client component; on
 * the server, write the id yourself: the field's id with `-description` or `-message` after it.
 *
 * @param fieldId The field's id.
 * @param texts The same hint and error {@link FieldMessage} gets.
 * @returns The id, or `undefined` when there is no line.
 */
const messageId = (fieldId: string, { description, error }: FieldTexts) => {
  if (error) return `${fieldId}-message`
  return description ? `${fieldId}-description` : undefined
}

export { FieldMessage, messageId }

//#endregion

//#region Types

/**
 * The hint and the error of a field.
 */
export type FieldTexts = {
  /**
   * A hint that goes with the field.
   * An error message takes its place while there is one.
   */
  description?: string
  /**
   * An error from outside, such as the server's "This email is taken".
   * Shown and announced at once.
   */
  error?: string
}

/**
 * The line's props.
 */
type Props = FieldTexts & {
  /**
   * The field's id, which the line's own id is made from.
   */
  fieldId: string
  /**
   * A `<p>` under a field (the default), or a `<span>` for inside a `<label>`.
   */
  as?: 'p' | 'span'
  /**
   * Extra classes for the line.
   */
  className?: string
}

//#endregion

//#region Helpers

/**
 * The exclamation mark before an error.
 *
 * @returns The icon.
 */
const ErrorIcon = () => (
  <svg viewBox='0 0 16 16' fill='currentColor' aria-hidden='true' className='mt-[0.15em] size-[1.1em] shrink-0'>
    <path d='M8 1a7 7 0 1 0 0 14A7 7 0 0 0 8 1Zm0 3.25a.75.75 0 0 1 .75.75v3.5a.75.75 0 0 1-1.5 0V5A.75.75 0 0 1 8 4.25ZM8 12a1 1 0 1 1 0-2 1 1 0 0 1 0 2Z' />
  </svg>
)

//#endregion
