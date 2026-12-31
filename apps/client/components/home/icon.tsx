//#region Constants

/**
 * The drawings, as strokes in a 24 by 24 box: the quiet part, then the part in the brand blue.
 */
const DRAWINGS = {
  clock: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z', 'M12 7v5l3.5 2'],
  horizon: ['M4 5h16v15H4zM8 3v4M16 3v4', 'M8 13.5h8M13 10.5l3 3-3 3'],
  pause: ['M4 5h16v14H4z', 'M10 9v6M14 9v6'],
  moon: ['M4 20h16', 'M18 13.5A7 7 0 0 1 9.5 5a7 7 0 1 0 8.5 8.5Z'],
  phone: ['M7 3h10v18H7z', 'M10 9h4M10 12.500h4M11 18h2'],
  price: ['M4 7h16v11H4z', 'M12 15a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z'],
  person: ['M5 20c.6-3.6 3.4-5.5 7-5.500s6.4 1.9 7 5.5', 'M12 11.500a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z'],
  check: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z', 'm8.5 12.2 2.5 2.5 4.5-5'],
  limit: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z', 'M6 18 18 6'],
  places: ['M4 20V9l8-5 8 5v11z', 'M9.5 20v-6h5v6'],
  calendar: ['M4 5h16v15H4zM8 3v4M16 3v4', 'M4 10h16'],
  mail: ['M3.5 6h17v12h-17z', 'm4 6.5 8 6.5 8-6.5'],
  scissors: ['M6 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z', 'M20 4 8.2 15.9M14.5 14.5 20 20M8.2 8.1 12 12'],
  cutlery: ['M5 3v5a3 3 0 0 0 6 0V3M8 3v18', 'M17 21V3c-2.5 1.5-3.5 4.5-3.5 8.5H17'],
  ball: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z', 'M5.5 5.8c3 3.3 3 9.1 0 12.4M18.5 5.8c-3 3.3-3 9.1 0 12.4'],
  care: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z', 'M12 8v8M8 12h8'],
  leaf: ['M5 19C4 10 10 4 20 4c0 10-6 16-15 15Z', 'm5 19 8-8'],
  note: ['M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z', 'M9 18V6l11-2v12'],
} as const

/**
 * The names of the drawings.
 */
export type IconName = keyof typeof DRAWINGS

//#endregion

//#region Component

/**
 * A small line drawing in two tones, left out for screen readers.
 *
 * @param props - The component's props
 * @param props.name - Which drawing
 * @returns The drawing
 */
export function Icon({ name }: { name: IconName }) {
  const [quiet, bright] = DRAWINGS[name]

  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="size-full">
      <path d={quiet} className="text-foreground-muted/50" />
      <path d={bright} className="text-brand" />
    </svg>
  )
}

//#endregion
