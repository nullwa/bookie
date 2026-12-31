'use client'

import type { ReactNode } from 'react'

//#region Component

/**
 * A list of cards whose borders light up near the pointer, so the light passes from one card to the next.
 * Each card must be positioned and have rounded corners.
 *
 * @param props - The component's props
 * @param props.className - The layout of the list
 * @param props.children - The cards, as items of a list
 * @returns The list
 */
export function Glow({ className, children }: { className: string; children: ReactNode }) {
  return (
    <ul
      onPointerMove={({ currentTarget, clientX, clientY }) => {
        for (const card of currentTarget.children as HTMLCollectionOf<HTMLElement>) {
          const box = card.getBoundingClientRect()
          card.style.setProperty('--x', `${clientX - box.left}px`)
          card.style.setProperty('--y', `${clientY - box.top}px`)
        }
      }}
      className={`glow ${className}`}
    >
      {children}
    </ul>
  )
}

//#endregion
