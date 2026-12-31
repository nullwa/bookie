import type { ComponentProps } from 'react'

//#region Component

/**
 * A link in the shape of a round button.
 * The `Button` of `@bookie/ui` is always a `<button>`, so it can't lead anywhere.
 *
 * @param props - The link's props, and its look
 * @param props.tone - The ground it's made for: `dark` and `outline` on white, `light` and `glass` on a colour
 * @param props.size - `md`, or `sm` in the header
 * @returns The link
 */
export function LinkButton({ tone = 'dark', size = 'md', className = '', children, ...rest }: ComponentProps<'a'> & { tone?: keyof typeof TONES; size?: keyof typeof SIZES }) {
  return (
    <a className={`inline-block rounded-full border text-center font-medium whitespace-nowrap transition-[scale,background-color,filter] duration-150 ease-soft select-none motion-safe:active:scale-97 ${TONES[tone]} ${SIZES[size]} ${className}`} {...rest}>
      {children}
    </a>
  )
}

//#endregion

//#region Helpers

/**
 * The colours of {@link LinkButton}.
 */
const TONES = {
  dark: 'border-eclipse bg-eclipse text-snow hover:brightness-160',
  light: 'border-white bg-white text-eclipse hover:brightness-93',
  outline: 'border-edge text-eclipse hover:bg-mist',
  glass: 'border-white/60 text-white hover:bg-white/14',
}

/**
 * The space inside {@link LinkButton}.
 */
const SIZES = {
  sm: 'px-4.5 py-[9px]',
  md: 'px-6 py-[13px]',
}

//#endregion
