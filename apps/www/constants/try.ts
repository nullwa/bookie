//#region Times

/**
 * The times the phone offers.
 */
export const TIMES = ['9:00', '10:30', '11:15', '13:30', '15:00', '16:30']

/**
 * The rows of the desk's calendar. Noon is the break.
 */
export const DAY = ['9:00', '9:45', '10:30', '11:15', '12:00', '13:30', '14:15', '15:00', '16:30']

//#endregion

//#region Looks

/**
 * The state of the alert with the desk's news, at each `StageType`.
 */
export const NEWS = { choosing: 'default', waiting: 'warning', accepted: 'success' } as const satisfies Record<StageType, string>

/**
 * The colours of a row of the desk's calendar: the ground, the text, and the bar at the start.
 */
export const ROWS = {
  free: 'text-foreground-muted *:first:bg-transparent',
  break: 'hatch text-foreground-muted *:first:bg-transparent',
  taken: 'bg-[#dbeeff] text-[#0061b8] *:first:bg-brand',
  waiting: 'bg-[#fff4df] text-[#946004] *:first:bg-[#f5a524]',
  accepted: 'bg-brand text-snow *:first:bg-[#0061b8]',
}

//#endregion
