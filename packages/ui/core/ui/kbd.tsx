'use client'

import { Fragment, type ComponentProps, type FC, type ReactNode } from 'react'
import { useRadius, useSize } from '../utils/theme'
import { cva, tm, type VariantProps } from '../utils/tw-merge'

/**
 * // core/ui/kbd.tsx
 * Figma source: → Kbd;
 *
 * A key on the keyboard, or a shortcut of several keys, set in the text: "Press ⌘ K to search".
 * Pass one key as `children`, or the keys of a shortcut as `keys`: each gets its own key cap,
 * joined by `separator`. Renders `<kbd>`, which screen readers know as keyboard input.
 */
const Kbd: FC<Props> = ({ keys, separator, children, variant, size, radius, className, ...rest }) => {
  size = useSize(size)
  radius = useRadius(radius, 'lg')
  if (keys?.length) {
    return (
      <kbd data-slot='kbd-group' className={tm('inline-flex items-center gap-1 font-sans text-foreground-muted', className)} {...rest}>
        {keys.map((key, i) => (
          <Fragment key={i}>
            {i > 0 && separator !== null && <span className={SEPARATOR[size ?? 'md']}>{separator ?? '+'}</span>}
            <kbd data-slot='kbd' className={styles({ variant, size, radius })}>
              {key}
            </kbd>
          </Fragment>
        ))}
      </kbd>
    )
  }
  return (
    <kbd data-slot='kbd' className={tm(styles({ variant, size, radius }), className)} {...rest}>
      {children}
    </kbd>
  )
}
Kbd.displayName = 'Kbd'
export { Kbd }

// types
type Props = ComponentProps<'kbd'> &
  VariantProps<typeof styles> & {
    /** the keys of a shortcut, in order: `['⌘', 'K']`; each gets its own key cap */
    keys?: ReactNode[]
    /** what sits between the keys of `keys`; `null` for nothing */
    separator?: ReactNode | null
  }

// consts
const SEPARATOR = { sm: 'text-xs', md: 'text-sm', lg: 'text-base' }

// styles
/** a key cap: a raised edge at the bottom in `outline`, a flat tint in `filled` */
const styles = cva(['inline-flex w-fit shrink-0 items-center justify-center font-sans font-medium whitespace-nowrap select-none [&_svg]:shrink-0'], {
  variants: {
    variant: {
      outline: 'border border-b-2 border-border bg-surface text-foreground-primary',
      filled: 'bg-surface-secondary text-foreground-primary',
      ghost: 'text-foreground-muted',
    },
    size: {
      sm: 'h-5 min-w-5 px-1 text-xs [&_svg]:size-3',
      md: 'h-6 min-w-6 px-1.5 text-sm [&_svg]:size-3.5',
      lg: 'h-7 min-w-7 px-1.5 text-base [&_svg]:size-4',
    },
    radius: { none: 'rounded-none', sm: 'rounded-sm', md: 'rounded-md', lg: 'rounded-lg' },
  },
  defaultVariants: { variant: 'outline', size: 'md', radius: 'sm' },
})
