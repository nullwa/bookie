'use client'

import { type ReactNode, type ComponentProps, type FC } from 'react'
import { useRadius, useSize } from '../utils/theme'
import { cva, tm, type VariantProps } from '../utils/tw-merge'

/**
 * // core/ui/badge.tsx
 * Figma source: → Badge;
 */
const Badge: FC<Props> = ({ label, count, prefix, suffix, state, variant, size, radius, className, ...rest }) => {
  size = useSize(size)
  radius = useRadius(radius)
  const hasLabel = !!label?.trim()
  const hasCount = count !== undefined
  if (!hasLabel && !hasCount && !prefix && !suffix) return null

  return (
    <span data-icononly={!hasLabel && !hasCount} data-prefix={!!prefix} data-suffix={!!suffix} className={tm(styles({ state, variant, size, radius }), className)} {...rest}>
      {prefix && <span className='shrink-0'>{prefix}</span>}
      {hasLabel && <span className='truncate first-letter:uppercase'>{label}</span>}
      {hasCount && <span className='tabular-nums'>{count}</span>}
      {suffix && <span className='shrink-0'>{suffix}</span>}
    </span>
  )
}
Badge.displayName = 'Badge'
export { Badge }

// types
type Props = Omit<ComponentProps<'span'>, 'prefix' | 'children'> &
  VariantProps<typeof styles> & {
    label?: string
    count?: number
    prefix?: ReactNode
    suffix?: ReactNode
  }

// styles
const styles = cva(
  ['inline-flex w-fit items-center justify-center gap-1', 'whitespace-nowrap select-none border font-medium [&_svg]:shrink-0', 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-eclipse dark:focus-visible:outline-snow'],
  {
    variants: {
      state: { default: null, neutral: null, brand: null, error: null, success: null, warning: null, info: null },
      variant: { solid: null, filled: null, outline: null, ghost: 'bg-transparent border-transparent' },
      size: {
        sm: 'h-5 min-w-5 text-xs [&_svg]:size-3 data-[icononly=true]:w-5 data-[icononly=false]:px-1 data-[icononly=false]:data-[prefix=true]:ps-0.5 data-[icononly=false]:data-[suffix=true]:pe-0.5',
        md: 'h-6 min-w-6 text-sm [&_svg]:size-3.5 data-[icononly=true]:w-6 data-[icononly=false]:px-1.5 data-[icononly=false]:data-[prefix=true]:ps-1 data-[icononly=false]:data-[suffix=true]:pe-1',
        lg: 'h-7 min-w-7 text-base [&_svg]:size-4 data-[icononly=true]:w-7 data-[icononly=false]:px-1.5 data-[icononly=false]:data-[prefix=true]:ps-1 data-[icononly=false]:data-[suffix=true]:pe-1',
      },
      radius: {
        none: 'rounded-none',
        sm: 'rounded-sm',
        md: 'rounded-md',
        lg: 'rounded-lg',
        rounded: 'rounded-full',
      },
    },
    compoundVariants: [
      // ─── state: default (dark in light mode, light in dark mode) ──────────────
      { state: 'default', variant: 'solid', class: 'bg-eclipse border-eclipse text-snow dark:bg-snow dark:border-snow dark:text-eclipse' },
      { state: 'default', variant: 'filled', class: 'bg-eclipse/10 border-eclipse/10 text-eclipse dark:bg-snow/10 dark:border-snow/10 dark:text-snow' },
      { state: 'default', variant: 'outline', class: 'bg-surface border-eclipse text-eclipse dark:border-snow dark:text-snow' },
      { state: 'default', variant: 'ghost', class: 'text-eclipse dark:text-snow' },

      // ─── state: neutral (follows theme tokens) ────────────────────────────────
      { state: 'neutral', variant: 'solid', class: 'bg-default border-border text-default-foreground' },
      { state: 'neutral', variant: 'filled', class: 'bg-surface-secondary border-border text-foreground-primary' },
      { state: 'neutral', variant: 'outline', class: 'bg-surface border-border text-foreground-primary' },
      { state: 'neutral', variant: 'ghost', class: 'text-foreground-primary' },

      // ─── state: brand ─────────────────────────────────────────────────────────
      { state: 'brand', variant: 'solid', class: 'bg-brand border-brand text-brand-foreground' },
      { state: 'brand', variant: 'filled', class: 'bg-brand-alt border-brand-alt text-brand-alt-foreground' },
      { state: 'brand', variant: 'outline', class: 'bg-surface border-brand text-brand-alt-foreground' },
      { state: 'brand', variant: 'ghost', class: 'text-brand-alt-foreground' },

      // ─── state: error ─────────────────────────────────────────────────────────
      { state: 'error', variant: 'solid', class: 'bg-error border-error text-error-foreground' },
      { state: 'error', variant: 'filled', class: 'bg-error-alt border-error-alt text-error-alt-foreground' },
      { state: 'error', variant: 'outline', class: 'bg-surface border-error text-error-alt-foreground' },
      { state: 'error', variant: 'ghost', class: 'text-error-alt-foreground' },

      // ─── state: success ───────────────────────────────────────────────────────
      { state: 'success', variant: 'solid', class: 'bg-success border-success text-success-foreground' },
      { state: 'success', variant: 'filled', class: 'bg-success-alt border-success-alt text-success-alt-foreground' },
      { state: 'success', variant: 'outline', class: 'bg-surface border-success text-success-alt-foreground' },
      { state: 'success', variant: 'ghost', class: 'text-success-alt-foreground' },

      // ─── state: warning ───────────────────────────────────────────────────────
      { state: 'warning', variant: 'solid', class: 'bg-warning border-warning text-warning-foreground' },
      { state: 'warning', variant: 'filled', class: 'bg-warning-alt border-warning-alt text-warning-alt-foreground' },
      { state: 'warning', variant: 'outline', class: 'bg-surface border-warning text-warning-alt-foreground' },
      { state: 'warning', variant: 'ghost', class: 'text-warning-alt-foreground' },

      // ─── state: info ──────────────────────────────────────────────────────────
      { state: 'info', variant: 'solid', class: 'bg-info border-info text-info-foreground' },
      { state: 'info', variant: 'filled', class: 'bg-info-alt border-info-alt text-info-alt-foreground' },
      { state: 'info', variant: 'outline', class: 'bg-surface border-info text-info-alt-foreground' },
      { state: 'info', variant: 'ghost', class: 'text-info-alt-foreground' },
    ],
    defaultVariants: {
      state: 'default',
      variant: 'solid',
      size: 'md',
      radius: 'sm',
    },
  }
)
