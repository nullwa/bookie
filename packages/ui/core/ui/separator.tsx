'use client'

import { type ComponentProps, type FC, type ReactNode } from 'react'
import { cva, tm, type VariantProps } from '../utils/tw-merge'

/**
 * // core/ui/separator.tsx
 * Figma source: → Separator;
 *
 * A thin line between groups of content: across a column, or down a row. With a `label`, the
 * text sits in the middle of the line, as in "or" between two ways to sign in.
 *
 * A separator is decorative by default and hidden from screen readers: most lines only repeat
 * what headings and spacing already say. Set `decorative={false}` when the line itself splits
 * content into parts, and it becomes `role='separator'`.
 */
const Separator: FC<Props> = ({ orientation = 'horizontal', decorative = true, label, variant, className, ...rest }) => {
  const vertical = orientation === 'vertical'
  const semantics = decorative ? { 'role': 'none' as const, 'aria-hidden': !label || undefined } : { 'role': 'separator' as const, 'aria-orientation': orientation }

  if (label && !vertical) {
    return (
      <div data-slot='separator' data-orientation={orientation} className={tm('flex w-full items-center gap-3 text-sm text-foreground-muted', className)} {...semantics} {...rest}>
        <span className={line({ variant, orientation })} />
        <span className='shrink-0'>{label}</span>
        <span className={line({ variant, orientation })} />
      </div>
    )
  }

  return <div data-slot='separator' data-orientation={orientation} className={tm(line({ variant, orientation }), className)} {...semantics} {...rest} />
}
Separator.displayName = 'Separator'
export { Separator }

// types
type Props = Omit<ComponentProps<'div'>, 'children'> &
  VariantProps<typeof line> & {
    /** a line across (`horizontal`) or down (`vertical`); a vertical one takes the height of its row */
    orientation?: 'horizontal' | 'vertical'
    /** `true` hides it from screen readers; `false` makes it a `separator` they announce */
    decorative?: boolean
    /** text in the middle of a horizontal line, such as "or" */
    label?: ReactNode
  }

// styles
const line = cva('shrink-0 border-border', {
  variants: {
    variant: { solid: 'border-solid', dashed: 'border-dashed' },
    orientation: {
      horizontal: 'h-0 w-full min-w-4 flex-1 border-t',
      vertical: 'w-0 self-stretch border-s',
    },
  },
  defaultVariants: { variant: 'solid', orientation: 'horizontal' },
})
