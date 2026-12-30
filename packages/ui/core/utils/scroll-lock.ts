//#region Types

/**
 * Where a finger last touched down, in px from the window's corner.
 */
type Point = {
  /**
   * The distance from the left.
   */
  x: number
  /**
   * The distance from the top.
   */
  y: number
}

//#endregion

//#region State

/**
 * How many open dialogs hold the lock.
 * One count for the whole page: a drawer that opens a modal is two holds, and the page scrolls again once both are closed.
 */
let holds = 0

/**
 * Where the current touch started, to tell which way it moves.
 */
let touch: Point = { x: 0, y: 0 }

//#endregion

//#region Scroll lock

/**
 * Stops the page scrolling behind an open dialog.
 * It cancels wheel and touch moves, except over a part of the dialog that can still scroll that way. The page's own
 * overflow is left alone: hiding it would leave its scrollbar's space as a strip the dimming can't cover.
 *
 * Each call is one hold, to be let go with {@link unlockScroll}.
 *
 * @example
 * useEffect(() => {
 *   if (!open) return
 *   lockScroll()
 *   return unlockScroll
 * }, [open])
 */
export function lockScroll() {
  if (holds++ > 0) return
  document.addEventListener('wheel', onWheel, { passive: false })
  document.addEventListener('touchstart', onTouchStart, { passive: true })
  document.addEventListener('touchmove', onTouchMove, { passive: false })
}

/**
 * Lets go of one hold of {@link lockScroll}.
 * The page scrolls again when the last one goes.
 */
export function unlockScroll() {
  holds = Math.max(0, holds - 1)
  if (holds > 0) return
  document.removeEventListener('wheel', onWheel)
  document.removeEventListener('touchstart', onTouchStart)
  document.removeEventListener('touchmove', onTouchMove)
}

//#endregion

//#region Helpers

/**
 * Cancels a wheel move that would scroll the page.
 *
 * @param e The wheel event.
 */
function onWheel(e: WheelEvent) {
  if (!canScroll(e.target, e.deltaX, e.deltaY)) e.preventDefault()
}

/**
 * Notes where a touch starts.
 *
 * @param e The touch event.
 */
function onTouchStart(e: TouchEvent) {
  touch = { x: e.touches[0].clientX, y: e.touches[0].clientY }
}

/**
 * Cancels a touch move that would scroll the page.
 *
 * @param e The touch event.
 */
function onTouchMove(e: TouchEvent) {
  if (e.cancelable && !canScroll(e.target, touch.x - e.touches[0].clientX, touch.y - e.touches[0].clientY)) e.preventDefault()
}

/**
 * Checks whether something between the target and its dialog can scroll further in a direction.
 *
 * @param target The element under the pointer or the finger.
 * @param dx The px to scroll across.
 * @param dy The px to scroll down.
 * @returns `true` when a part of the dialog takes the move, `false` when it would reach the page.
 */
function canScroll(target: EventTarget | null, dx: number, dy: number) {
  const vertical = Math.abs(dy) >= Math.abs(dx)
  const delta = vertical ? dy : dx
  for (let el = target instanceof Element ? target : null; el && !(el instanceof HTMLDialogElement); el = el.parentElement) {
    const style = getComputedStyle(el)
    if (!/(auto|scroll)/.test(vertical ? style.overflowY : style.overflowX)) continue
    const [pos, view, full] = vertical ? [el.scrollTop, el.clientHeight, el.scrollHeight] : [Math.abs(el.scrollLeft), el.clientWidth, el.scrollWidth]
    if ((delta < 0 && pos > 0) || (delta > 0 && pos + view < full - 1)) return true
  }
  return false
}

//#endregion
