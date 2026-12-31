//#region Types

/**
 * A side of an element.
 */
export type Side = 'top' | 'right' | 'bottom' | 'left'

/**
 * The edges of what a panel opens beside, in px from the window's corner.
 * An element's `getBoundingClientRect()` is one.
 */
export type Box = Pick<DOMRect, Side>

/**
 * How {@link placeBeside} places a panel.
 */
export type Placement = {
  /**
   * The side of the anchor to open on; `bottom` by default.
   */
  side?: Side
  /**
   * How the panel lines up with the anchor along that side; `start` by default.
   * Above or below it, `start` is where text starts: the left edge, or the right one in right-to-left text. Beside it, `start` is the top.
   */
  align?: 'start' | 'center' | 'end'
  /**
   * The px between the anchor and the panel.
   */
  gap: number
  /**
   * `true` (the default) opens on the opposite side when the panel doesn't fit and there is more room there; `false` never does.
   */
  flip?: boolean
  /**
   * `true` (the default) keeps the panel in the window when its anchor scrolls out; `false` lets it leave with its anchor, off the top or the bottom.
   */
  stay?: boolean
  /**
   * `true` raises the panel by its own padding and border, so the first item inside is level with the anchor; `false` (the default) doesn't.
   */
  level?: boolean
  /**
   * Sets `--arrow` on the panel: where an arrow at the anchor's centre goes, in px along the panel's edge.
   * The numbers are the px it keeps off the panel's corners, across (`x`) and down (`y`).
   */
  arrow?: { x: number; y: number }
}

//#endregion

//#region Constants

/**
 * The px kept free between a panel and the window's edge.
 */
export const EDGE = 8

/**
 * The side to flip to when there is no room.
 */
const OPPOSITE: Record<Side, Side> = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' }

//#endregion

//#region Position

/**
 * Places an open panel beside an element.
 * It opens on the side asked for, or the opposite one when there is more room there, and is kept in the window. The panel
 * must be showing and `position: fixed`, so it can be measured and moved.
 *
 * @param panel The panel.
 * @param anchor What it opens beside.
 * @param placement The side, the alignment, the gap, and what to do without room.
 * @returns The side it went to.
 *
 * @example
 * panel.showPopover()
 * placeBeside(panel, button.getBoundingClientRect(), { side: 'top', align: 'center', gap: 8 })
 */
export function placeBeside(panel: HTMLElement, anchor: Box, { side: wanted = 'bottom', align = 'start', gap, flip = true, stay = true, level = false, arrow }: Placement): Side {
  const { width, height } = panel.getBoundingClientRect()
  const room = roomAround(anchor, gap)
  const size = wanted === 'top' || wanted === 'bottom' ? height : width
  const side = flip && room[wanted] < size && room[OPPOSITE[wanted]] > room[wanted] ? OPPOSITE[wanted] : wanted
  const vertical = side === 'top' || side === 'bottom'

  // text that runs from the right starts at the right edge
  const mirrored = vertical && align !== 'center' && getComputedStyle(panel).direction === 'rtl'
  const atStart = (align === 'start') !== mirrored

  // where the panel starts along the anchor's edge
  const along = (start: number, end: number, length: number) =>
    align === 'center' ? (start + end - length) / 2
    : atStart ? start
    : end - length

  let x: number
  let y: number
  if (vertical) {
    x = along(anchor.left, anchor.right, width)
    y = side === 'top' ? anchor.top - gap - height : anchor.bottom + gap
  } else {
    x = side === 'left' ? anchor.left - gap - width : anchor.right + gap
    y = along(anchor.top, anchor.bottom, height)
  }
  if (level) {
    const style = getComputedStyle(panel)
    y -= parseFloat(style.paddingTop) + parseFloat(style.borderTopWidth)
  }

  const at = moveTo(panel, x, y, stay)
  if (arrow) {
    // it points at the anchor's centre, kept off the panel's corners
    const to = vertical ? clamp((anchor.left + anchor.right) / 2 - at.x, arrow.x, width - arrow.x) : clamp((anchor.top + anchor.bottom) / 2 - at.y, arrow.y, height - arrow.y)
    panel.style.setProperty('--arrow', `${Math.round(to)}px`)
  }
  return side
}

/**
 * Moves an open panel to a point of the window, or as near as it can go without crossing an edge.
 *
 * @param panel The panel, showing and `position: fixed`.
 * @param x The px from the window's left.
 * @param y The px from the window's top.
 * @param stay `true` keeps all of it in the window; `false` only its left and right edges.
 * @returns Where it went, before rounding to whole px.
 */
export function moveTo(panel: HTMLElement, x: number, y: number, stay = true) {
  const { width, height } = panel.getBoundingClientRect()
  const view = windowSize()
  const at = { x: clamp(x, EDGE, view.width - width - EDGE), y: stay ? clamp(y, EDGE, view.height - height - EDGE) : y }
  panel.style.left = `${Math.round(at.x)}px`
  panel.style.top = `${Math.round(at.y)}px`
  return at
}

/**
 * Measures the room for a panel on each side of an element.
 *
 * @param anchor What the panel opens beside.
 * @param gap The px between the two.
 * @returns The px a panel can take on each side; negative when the element is out of the window.
 */
export function roomAround(anchor: Box, gap: number): Record<Side, number> {
  const view = windowSize()
  return {
    top: anchor.top - gap - EDGE,
    bottom: view.height - anchor.bottom - gap - EDGE,
    left: anchor.left - gap - EDGE,
    right: view.width - anchor.right - gap - EDGE,
  }
}

/**
 * Measures the window without its scrollbars, which a panel shouldn't cover.
 *
 * @returns Its width and height, in px.
 */
export function windowSize() {
  const { clientWidth: width, clientHeight: height } = document.documentElement
  return { width, height }
}

//#endregion

//#region Following

/**
 * Places a panel again whenever something scrolls or the window changes size.
 *
 * @param place What places the panel.
 * @returns Stops following; call it when the panel closes.
 *
 * @example
 * useEffect(() => {
 *   if (open) return followAnchor(place)
 * }, [open, place])
 */
export function followAnchor(place: () => void) {
  window.addEventListener('scroll', place, true)
  window.addEventListener('resize', place)
  return () => {
    window.removeEventListener('scroll', place, true)
    window.removeEventListener('resize', place)
  }
}

//#endregion

//#region Helpers

/**
 * Keeps a number between two limits.
 *
 * @param value The number.
 * @param min The lowest it can be.
 * @param max The highest it can be; `min` wins when it is lower.
 * @returns The number, or the limit it passed.
 */
const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), Math.max(min, max))

//#endregion
