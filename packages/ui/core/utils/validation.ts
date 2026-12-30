import { type AriaAttributes, type ChangeEvent, type FocusEvent, type FormEvent, type Ref, useCallback, useEffect, useId, useRef, useState } from 'react'
import { type FieldTexts, messageId } from '../ui/field-message'

//#region Types

/**
 * The hint, the error and the rule of a field.
 * `V` is what the rule is given: the text of an input, or whether a checkbox is on.
 */
export type FieldProps<V> = FieldTexts & {
  /**
   * Your own rule, given the value.
   * Return a message to block the form, or nothing to accept it.
   */
  validate?: (value: V) => string | undefined | null
}

/**
 * The field's name: a `label`, or an `aria-label` or `aria-labelledby` when none is shown.
 */
export type FieldName = { label: string } | { 'label'?: undefined; 'aria-label': string } | { 'label'?: undefined; 'aria-labelledby': string }

/**
 * The elements it can check.
 */
type FieldElement = HTMLInputElement | HTMLTextAreaElement

/**
 * What {@link useValidation} reads from the field's props.
 */
type Options<T extends FieldElement> = FieldTexts &
  Pick<AriaAttributes, 'aria-describedby' | 'aria-invalid'> & {
    /**
     * The field's id; generated when left out.
     */
    id?: string
    /**
     * The ref passed to the field, set along with its own.
     */
    ref?: Ref<T>
    /**
     * The field's own rule, given the element.
     */
    rule?: (el: T) => string | undefined | null
    /**
     * When the message first shows, besides on a submit.
     * `leave` waits until the field was typed in and left, for text; `change` shows it at once, for a checkbox.
     */
    showOn: 'leave' | 'change'
    /**
     * Called on every change, once the value is checked.
     */
    onChange?: (e: ChangeEvent<T>) => void
    /**
     * Called when the field is left.
     */
    onBlur?: (e: FocusEvent<T>) => void
    /**
     * Called when the form finds the value invalid.
     */
    onInvalid?: (e: FormEvent<T>) => void
    /**
     * Called after a form reset, once the field has its first value back.
     */
    afterReset?: (el: T) => void
  }

//#endregion

//#region Validation

/**
 * Checks a field and keeps its error message.
 * The browser's own checks (`required`, `type='email'`, `pattern`…) and your rule both count. Once a message may show, it
 * follows every change, so it goes the moment the value is right. A form reset clears it.
 *
 * @param options The field's props that it reads, its rule, and when to show the message.
 * @returns The parts of the field:
 * - `inner`: a ref to the element.
 * - `fieldId`: the id the label points at.
 * - `message`: the error to show, if any.
 * - `invalid`: `true` while an error shows or `aria-invalid` is set, else `false`.
 * - `field`: props for the element, to spread after its own.
 */
export function useValidation<T extends FieldElement>(options: Options<T>) {
  const { id, description, error, rule, ref, showOn, onChange, onBlur, onInvalid, afterReset } = options
  const autoId = useId()
  const fieldId = id ?? autoId

  const inner = useRef<T>(null)
  const setRefs = useCallback(
    (node: T | null) => {
      inner.current = node
      assignRef(ref, node)
    },
    [ref]
  )

  const [own, setOwn] = useState<string>()
  const touched = useRef(false)

  // the rule runs through setCustomValidity, so the form's own checks (and :invalid) see its result too
  const check = (el: T) => {
    if (rule) el.setCustomValidity(rule(el) ?? '')
    return el.validity.valid ? undefined : el.validationMessage
  }

  // keep the custom check current for values set from outside (a controlled value, a default, a reset)
  useEffect(() => {
    if (inner.current) check(inner.current)
  })

  // a form reset clears the message, and the field starts over as untouched
  const resetDone = useRef(afterReset)
  useEffect(() => {
    resetDone.current = afterReset
  })
  useEffect(() => {
    const form = inner.current?.form
    if (!form) return
    const reset = () => {
      touched.current = false
      setOwn(undefined)
      // the reset event fires before the value changes back
      setTimeout(() => inner.current && resetDone.current?.(inner.current))
    }
    form.addEventListener('reset', reset)
    return () => form.removeEventListener('reset', reset)
  }, [])

  // whether the mouse or a finger is down, for the moment the field is left
  const pressing = useRef(false)
  useEffect(() => {
    const down = () => (pressing.current = true)
    const up = () => (pressing.current = false)
    window.addEventListener('pointerdown', down, true)
    window.addEventListener('pointerup', up, true)
    window.addEventListener('pointercancel', up, true)
    return () => {
      window.removeEventListener('pointerdown', down, true)
      window.removeEventListener('pointerup', up, true)
      window.removeEventListener('pointercancel', up, true)
    }
  }, [])

  const handleChange = (e: ChangeEvent<T>) => {
    const next = check(e.currentTarget)
    if (showOn === 'change' || touched.current) setOwn(next)
    onChange?.(e)
  }

  const handleBlur = (e: FocusEvent<T>) => {
    if (showOn === 'leave') {
      // leaving an empty field you never typed in isn't a mistake yet
      if (e.currentTarget.value !== '') touched.current = true
      const show = () => {
        if (touched.current && inner.current) setOwn(check(inner.current))
      }
      // a press on a button takes the focus before the click: a message showing now would move the button away
      // from under the pointer, and the click would miss it, so it waits until the click is done
      if (pressing.current) {
        const wait = new AbortController()
        const done = () => {
          wait.abort()
          setTimeout(show)
        }
        window.addEventListener('pointerup', done, { signal: wait.signal })
        window.addEventListener('pointercancel', done, { signal: wait.signal })
      } else show()
    }
    onBlur?.(e)
  }

  const handleInvalid = (e: FormEvent<T>) => {
    const el = e.currentTarget
    // show our message instead of the browser's bubble, and focus the first field that needs fixing
    e.preventDefault()
    touched.current = true
    setOwn(el.validationMessage)
    if (el.form?.querySelector(':invalid') === el) el.focus()
    onInvalid?.(e)
  }

  const message = error ?? own
  const ariaInvalid = options['aria-invalid']

  return {
    inner,
    fieldId,
    message,
    invalid: !!message || ariaInvalid === true || ariaInvalid === 'true',
    field: {
      'ref': setRefs,
      'id': fieldId,
      'aria-invalid': message ? true : ariaInvalid,
      'aria-describedby': [messageId(fieldId, { description, error: message }), options['aria-describedby']].filter(Boolean).join(' ') || undefined,
      'onChange': handleChange,
      'onBlur': handleBlur,
      'onInvalid': handleInvalid,
    },
  }
}

//#endregion

//#region Helpers

/**
 * Sets a ref of either kind.
 *
 * @param ref The ref: a function, an object, or none.
 * @param value The element, or `null` when it leaves the page.
 */
const assignRef = <T>(ref: Ref<T> | undefined, value: T | null) => {
  if (typeof ref === 'function') ref(value)
  else if (ref) ref.current = value
}

//#endregion
