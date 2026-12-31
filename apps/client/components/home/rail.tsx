'use client'

import { Button } from '@bookie/ui/button'
import { type ReactNode, useRef } from 'react'
import { Chevron, Heading } from './parts'

//#region Component

/**
 * A heading over a row of cards that runs past the column and scrolls sideways, by hand or with two buttons.
 *
 * @param props - The component's props
 * @param props.id - Its name, for links
 * @param props.title - The heading, in black
 * @param props.rest - The rest of it, in grey
 * @param props.children - The cards, as items of a list
 * @returns The section
 */
export function Rail({ id, title, rest, children }: { id?: string; title: string; rest: string; children: ReactNode }) {
  const row = useRef<HTMLUListElement>(null)

  /**
   * Scrolls by one card.
   *
   * @param way - `1` for the next card, `-1` for the one before
   */
  function move(way: 1 | -1) {
    const step = row.current?.firstElementChild?.clientWidth ?? 0
    row.current?.scrollBy({ left: way * (step + 8), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }

  return (
    <section id={id} className="rule scroll-mt-16">
      <div className="mx-auto w-[calc(100%-2rem)] max-w-272 border-x border-separator">
        <Heading title={title} rest={rest}>
          <div className="flex gap-2">
            <Button aria-label="Back" state="neutral" variant="outline" onClick={() => move(-1)} prefix={<Chevron className="rotate-180" />} />
            <Button aria-label="Next" state="neutral" variant="outline" onClick={() => move(1)} prefix={<Chevron className="" />} />
          </div>
        </Heading>
      </div>
      <ul ref={row} className="bleed relative flex snap-x snap-mandatory gap-2 overflow-x-auto border-t border-separator py-2">
        {children}
      </ul>
    </section>
  )
}

//#endregion
