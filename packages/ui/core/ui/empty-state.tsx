'use client'

import { type ComponentProps, type FC, type ReactNode } from 'react'
import { useRadius, useSize } from '../utils/theme'
import { cva, tm, type VariantProps } from '../utils/tw-merge'

/**
 * // core/ui/empty-state.tsx
 * Figma source: → Empty State;
 *
 * What a list, table or page shows when it has nothing in it: an icon, a title that says what
 * is missing, a line on why or what to do, and the action that fills it. Also for no search
 * results, and for an error that left nothing to show.
 */
const EmptyState: FC<Props> = ({ icon, title, description, actions, titleAs: Heading = 'h3', children, variant, size, radius, className, ...rest }) => {
  size = useSize(size)
  radius = useRadius(radius)

  return (
    <div data-slot='empty-state' className={tm(styles({ variant, size, radius }), className)} {...rest}>
      {icon && (
        <div aria-hidden='true' className={tm('flex shrink-0 items-center justify-center bg-surface-secondary text-foreground-muted', ICON[size ?? 'md'], ICON_RADIUS[radius])}>
          {icon}
        </div>
      )}
      {(title || description) && (
        <div className='flex max-w-md flex-col gap-1'>
          {title && <Heading className={tm('font-semibold text-foreground-primary', TITLE[size ?? 'md'])}>{title}</Heading>}
          {description && <p className='text-base text-foreground-muted'>{description}</p>}
        </div>
      )}
      {children}
      {actions && <div className='flex flex-wrap items-center justify-center gap-2'>{actions}</div>}
    </div>
  )
}
EmptyState.displayName = 'EmptyState'
export { EmptyState }

// types
type Props = Omit<ComponentProps<'div'>, 'title'> &
  VariantProps<typeof styles> & {
    /** a picture of what is missing, usually an icon */
    icon?: ReactNode
    /** what is missing: "No invoices yet" */
    title?: ReactNode
    /** why it is empty, or what to do about it */
    description?: ReactNode
    /** the buttons that fill it: "Create invoice" */
    actions?: ReactNode
    /** the title's heading level, to fit the page's outline */
    titleAs?: 'h2' | 'h3' | 'h4' | 'p'
  }

// consts
const ICON = { sm: 'size-8 [&_svg]:size-4', md: 'size-10 [&_svg]:size-5', lg: 'size-12 [&_svg]:size-6' }
const ICON_RADIUS = { none: 'rounded-none', sm: 'rounded-sm', md: 'rounded-md', lg: 'rounded-lg', rounded: 'rounded-full' }
const TITLE = { sm: 'text-base', md: 'text-base', lg: 'text-lg' }

// styles
const styles = cva('flex w-full flex-col items-center justify-center text-center', {
  variants: {
    variant: {
      plain: null,
      dashed: 'border border-dashed border-border',
      filled: 'bg-surface-secondary/50',
    },
    size: {
      sm: 'gap-3 px-4 py-6',
      md: 'gap-4 px-6 py-10',
      lg: 'gap-5 px-8 py-16',
    },
    radius: { none: 'rounded-none', sm: 'rounded-sm', md: 'rounded-md', lg: 'rounded-xl', rounded: 'rounded-xl' },
  },
  defaultVariants: { variant: 'plain', size: 'md', radius: 'sm' },
})
