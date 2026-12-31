import type { ReactNode } from 'react'

//#region Component

/**
 * The name of an icon.
 */
export type IconName = keyof typeof SHAPES

/**
 * A line icon in the colour of the text around it. It's hidden from screen readers.
 *
 * @param props - The icon's props
 * @param props.name - Which icon
 * @param props.size - Its width and height in pixels
 * @param props.stroke - The width of its lines, in a box of 24
 * @param props.className - More classes
 * @returns The icon
 */
export function Icon({ name, size = 16, stroke = 2, className = '' }: { name: IconName; size?: number; stroke?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth={stroke} strokeLinecap='round' strokeLinejoin='round' aria-hidden='true' className={`flex-none ${className}`}>
      {SHAPES[name]}
    </svg>
  )
}

//#endregion

//#region Shapes

/**
 * The shapes of each icon, in a box of 24 by 24.
 */
const SHAPES = {
  plus: <path d='M12 5v14M5 12h14' />,
  check: <path d='M5 12.5l4.5 4.5L19 7.5' />,
  previous: <path d='M15 5l-7 7 7 7' />,
  next: <path d='M9 5l7 7-7 7' />,
  down: <path d='M7 10l5 5 5-5' />,
  updown: <path d='M8 9l4-4 4 4M8 15l4 4 4-4' />,
  search: <path d='M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4' />,
  calendar: <path d='M4 6h16v14H4zM4 10h16M8 3v4M16 3v4' />,
  inbox: <path d='M4 5h16v14H4zM4 13h5l1.5 2.5h3L15 13h5' />,
  person: <path d='M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM5 20c.6-3.5 3.4-5 7-5s6.4 1.5 7 5' />,
  people: <path d='M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM3 19c.5-3 2.8-4.5 6-4.5s5.5 1.5 6 4.5M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14.8c1.7.7 2.7 2.1 3 4.2' />,
  label: <path d='M4 4h8l8 8-8 8-8-8zM8.5 8.5h.01' />,
  clock: <path d='M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2' />,
  phone: <path d='M6 3h3l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v3a3 3 0 0 1-3 3A15 15 0 0 1 3 6a3 3 0 0 1 3-3z' />,
  door: <path d='M6 21V4h12v17M4 21h16M14 12h.01' />,
  link: <path d='M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1' />,
  mail: <path d='M3.5 5.5h17v13h-17zM4 6l8 7 8-7' />,
  menu: <path d='M2 8h20M2 17h20' />,
  confirmed: (
    <>
      <circle cx='12' cy='12' r='10' />
      <path d='m16 9-5.5 5.5L8 12' />
    </>
  ),
  waiting: (
    <>
      <circle cx='12' cy='12' r='10' />
      <path d='M12 6v6l4 2' />
    </>
  ),
  chat: (
    <path d='M16 10a2 2 0 0 1-2 2H6.828a2 2 0 0 0-1.414.586l-2.202 2.202A.71.71 0 0 1 2 14.286V4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2zM20 9a2 2 0 0 1 2 2v10.286a.71.71 0 0 1-1.212.502l-2.202-2.202A2 2 0 0 0 17.172 19H10a2 2 0 0 1-2-2v-1' />
  ),
  tap: (
    <path d='M22 14a8 8 0 0 1-8 8M18 11v-1a2 2 0 0 0-2-2 2 2 0 0 0-2 2M14 10V9a2 2 0 0 0-2-2 2 2 0 0 0-2 2v1M10 9.5V4a2 2 0 0 0-2-2 2 2 0 0 0-2 2v10M18 11a2 2 0 1 1 4 0v3a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15' />
  ),
  palette: (
    <>
      <path d='M12 22a1 1 0 0 1 0-20 10 9 0 0 1 10 9 5 5 0 0 1-5 5h-2.25a1.75 1.75 0 0 0-1.4 2.8l.3.4a1.75 1.75 0 0 1-1.4 2.8z' />
      <path d='M13.5 6.5h.01M17.5 10.5h.01M6.5 12.5h.01M8.5 7.5h.01' />
    </>
  ),
  steps: <path d='M11 5h10M11 12h10M11 19h10M4 4h1v5M4 9h2M6.5 20H3.4c0-1 2.6-1.925 2.6-3.5a1.5 1.5 0 0 0-2.6-1.02' />,
  agenda: (
    <>
      <rect x='3' y='3' width='18' height='18' rx='2' />
      <path d='M8 2v3M16 2v3M3 9h18M8 13h.01M12 13h.01M16 13h.01M8 17h.01M12 17h.01M16 17h.01' />
    </>
  ),
  briefcase: (
    <>
      <rect width='20' height='14' x='2' y='6' rx='2' />
      <path d='M12 12h.01M16 6V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2M22 13a18.15 18.15 0 0 1-20 0' />
    </>
  ),
  tag: <path d='M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42zM7.5 7.5h.01' />,
  help: (
    <>
      <circle cx='12' cy='12' r='10' />
      <path d='M9 9.5a3 2.5 0 0 1 6 0c0 2-2 2-3 3.5M12 17h.01' />
    </>
  ),
  sparkle: (
    <>
      <path d='M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594zM20 2v4M22 4h-4' />
      <circle cx='4' cy='20' r='2' />
    </>
  ),
} satisfies Record<string, ReactNode>

//#endregion
