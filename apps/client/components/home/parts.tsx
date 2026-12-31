import Link from 'next/link'
import { Fragment, type ReactNode } from 'react'

//#region Components

/**
 * A band of the page: a line under it from edge to edge, and the two lines of the column at its sides.
 *
 * @param props - The component's props
 * @param props.id - Its name, for links
 * @param props.className - The space inside the column
 * @param props.children - What it holds
 * @returns The section
 */
export function Band({ id, className = '', children }: { id?: string; className?: string; children: ReactNode }) {
  return (
    <section id={id} className="rule scroll-mt-16">
      <div className={`relative mx-auto w-[calc(100%-2rem)] max-w-272 border-x border-separator ${className}`}>{children}</div>
    </section>
  )
}

/**
 * The heading of a section: a sentence in black, one in grey after it, and a small blue mark on the line of the column.
 * Its words light up one after another with the scroll.
 *
 * @param props - The component's props
 * @param props.title - The sentence in black
 * @param props.rest - The sentence in grey
 * @param props.children - What stands at the right, such as a link
 * @returns The heading
 */
export function Heading({ title, rest, children }: { title: string; rest?: string; children?: ReactNode }) {
  return (
    <div className="relative flex flex-wrap items-end justify-between gap-x-10 gap-y-7 px-5 pt-16 pb-8 md:px-8 md:pt-24 md:pb-10">
      <span aria-hidden="true" className="tick absolute top-18 -left-px h-6 w-0.5 origin-top bg-brand md:top-25.5" />
      <h2 className="words max-w-124 text-[clamp(1.625rem,3.2vw,2.125rem)] leading-[1.15] font-medium tracking-[-0.035em] text-balance">
        <Words from={0}>{title}</Words>{' '}
        {rest && (
          <span className="text-foreground-muted">
            <Words from={title.split(' ').length}>{rest}</Words>
          </span>
        )}
      </h2>
      {children}
    </div>
  )
}

/**
 * A link that looks like a button of the kit.
 *
 * @param props - The component's props
 * @param props.href - Where it goes
 * @param props.quiet - `true` for white with a border, `false` for black with an arrow
 * @param props.children - Its words
 * @returns The link
 */
export function Action({ href, quiet = false, children }: { href: string; quiet?: boolean; children: string }) {
  const look = quiet ? 'border-border bg-white hover:bg-background-primary focus-visible:outline-brand' : 'border-eclipse bg-eclipse text-snow shadow-skeuomorphic hover:bg-eclipse/90 focus-visible:outline-eclipse'

  return (
    <Link href={href} className={`group relative inline-flex overflow-hidden h-9 shrink-0 items-center gap-1.5 rounded-md border px-3.5 text-[14px] font-medium whitespace-nowrap transition-[background-color,scale] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 motion-safe:active:scale-[0.985] pointer-coarse:h-11 ${look}`}>
      {!quiet && <span aria-hidden="true" className="absolute inset-y-0 -left-1/2 w-1/3 -skew-x-20 bg-linear-to-r from-transparent via-white/25 to-transparent transition-none group-hover:translate-x-[500%] group-hover:transition-[translate] group-hover:duration-800 motion-reduce:hidden" />}
      {children}
      {!quiet && <Chevron className="size-3.5 opacity-60 transition-[translate,opacity] duration-200 group-hover:translate-x-0.5 group-hover:opacity-100" />}
    </Link>
  )
}

/**
 * A small arrow to the right.
 *
 * @param props - The component's props
 * @param props.className - Its size and its look
 * @returns The arrow
 */
export function Chevron({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d="m6 3.5 4.5 4.5L6 12.5" />
    </svg>
  )
}

/**
 * The ring of a click or a tap, in the middle of what is touched. Its parent must be positioned.
 *
 * @returns The ring
 */
export function Tap() {
  return <span className="tap" />
}

/**
 * A light that runs along the border of a window, for the parts of the page that can be used.
 * Its parent must be positioned and have rounded corners.
 *
 * @returns The light, as decoration
 */
export function Beam() {
  return <span aria-hidden="true" className="beam" />
}

//#endregion

//#region Helpers

/**
 * A sentence cut into words, each with its place in the heading.
 *
 * @param props - The component's props
 * @param props.from - The place of its first word
 * @param props.children - The sentence
 * @returns The words
 */
function Words({ from, children }: { from: number; children: string }) {
  return children.split(' ').map((word, index) => (
    <Fragment key={`${index} ${word}`}>
      {index > 0 && ' '}
      <span style={{ animationRange: `cover ${6 + (from + index) * 1.5}% cover ${16 + (from + index) * 1.5}%` }}>{word}</span>
    </Fragment>
  ))
}

//#endregion
