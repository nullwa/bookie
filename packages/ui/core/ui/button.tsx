'use client'

import { createContext, useContext, type ComponentProps, type ReactNode, type FC } from 'react'
import { useRadius, useSize } from '../utils/theme'
import { tm, cva, type VariantProps } from '../utils/tw-merge'

/**
 * What the development warnings read. Bundlers fill it in, and projects without Node's types don't know it.
 */
declare const process: { env: { NODE_ENV?: string } }

/**
 * // core/ui/button.tsx
 * Figma source: → Button;
 */
const Button: FC<Props> = ({ label, prefix, suffix, loading, disabled, size, state, variant, radius, type = 'button', className, ...rest }) => {
  // inside a ButtonGroup, props left out fall back to the group's (empty everywhere else)
  const { size: groupSize, state: groupState, variant: groupVariant, grouped } = useContext(ButtonContext)
  size = useSize(size ?? groupSize)
  radius = useRadius(radius)
  state ??= groupState
  variant ??= groupVariant
  const hasText = !!label?.trim()

  if (process.env.NODE_ENV !== 'production' && !hasText && prefix && suffix) {
    console.warn('[Button]: icon-only buttons accept a single icon. Use either `prefix` or `suffix`, not both.')
  }

  return (
    <button type={type} data-onlyicon={!hasText} data-prefix={!!prefix} data-suffix={!!suffix} aria-busy={loading} disabled={disabled || loading} className={tm(styles({ state, variant, size, radius }), grouped && GROUPED, className)} {...rest}>
      {/* content stays in the layout (invisible) so the width doesn't change while loading */}
      <span className={tm('contents', loading && 'invisible')}>
        {prefix && <span className='shrink-0'>{prefix}</span>}
        {hasText && <span className='first-letter:uppercase'>{label}</span>}
        {suffix && <span className='shrink-0'>{suffix}</span>}
      </span>
      {loading && (
        <span className='absolute inset-0 flex items-center justify-center'>
          <Spinner />
        </span>
      )}
    </button>
  )
}
Button.displayName = 'Button'
export { Button }

// types
type Props = Omit<ComponentProps<'button'>, 'prefix' | 'children'> &
  VariantProps<typeof styles> & {
    loading?: boolean
    prefix?: ReactNode
    suffix?: ReactNode
  } & ({ label: string } | { 'label'?: undefined; 'aria-label': string }) // icon-only needs aria-label

// context
export type ButtonDefaults = Pick<VariantProps<typeof styles>, 'size' | 'state' | 'variant'>
export const ButtonContext = createContext<ButtonDefaults & { grouped?: boolean }>({})

/** a joined button must not shrink away from its neighbours, so a press deepens the tone instead */
const GROUPED = 'motion-safe:active:scale-100 motion-safe:active:brightness-90'

// functions
const Spinner = () => (
  <svg className='size-[1.15em]' xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' aria-hidden='true'>
    <path d='M12,1A11,11,0,1,0,23,12,11,11,0,0,0,12,1Zm0,19a8,8,0,1,1,8-8A8,8,0,0,1,12,20Z' opacity='.25' fill='currentColor' />
    <path d='M12,4a8,8,0,0,1,7.89,6.7A1.53,1.53,0,0,0,21.38,12h0a1.5,1.5,0,0,0,1.48-1.75,11,11,0,0,0-21.72,0A1.5,1.5,0,0,0,2.62,12h0a1.53,1.53,0,0,0,1.49-1.3A8,8,0,0,1,12,4Z' fill='currentColor'>
      <animateTransform attributeName='transform' type='rotate' dur='0.75s' values='0 12 12;360 12 12' repeatCount='indefinite' />
    </path>
  </svg>
)

// styles
const styles = cva(
  [
    'group/button relative flex items-center justify-center gap-1.5 cursor-pointer [&_svg]:shrink-0',
    'whitespace-nowrap select-none border',
    // 150ms in on hover, 120ms out, 90ms on press
    'transition-[color,background-color,border-color,box-shadow,scale,filter] duration-120 hover:duration-150 active:duration-90',
    // press: a small sink, or a deeper tone when the user asks for reduced motion
    'motion-safe:active:scale-[0.985] motion-reduce:active:brightness-90',
    'disabled:opacity-60 disabled:pointer-events-none',
    // focus: a 2px ring 2px off the control, drawn at once (outline is not transitioned)
    'focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-current',
  ],
  {
    variants: {
      state: { default: null, neutral: null, brand: null, error: null, success: null, warning: null, info: null },
      variant: { solid: null, filled: null, outline: null, ghost: 'bg-transparent border-transparent', link: 'bg-transparent border-transparent underline-offset-4 hover:underline' },
      size: {
        sm: 'h-7 text-sm [&_svg]:size-3.5 data-[onlyicon=true]:w-7 data-[onlyicon=false]:px-2 data-[onlyicon=false]:data-[prefix=true]:ps-1.5 data-[onlyicon=false]:data-[suffix=true]:pe-1.5',
        md: 'h-8 text-base [&_svg]:size-4 data-[onlyicon=true]:w-8 data-[onlyicon=false]:px-2.5 data-[onlyicon=false]:data-[prefix=true]:ps-2 data-[onlyicon=false]:data-[suffix=true]:pe-2',
        lg: 'h-9 text-base [&_svg]:size-4.5 data-[onlyicon=true]:w-9 data-[onlyicon=false]:px-4 data-[onlyicon=false]:data-[prefix=true]:ps-3 data-[onlyicon=false]:data-[suffix=true]:pe-3',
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
      { state: 'default', variant: 'solid', class: 'bg-eclipse hover:bg-eclipse/90 border-eclipse text-snow dark:bg-snow dark:hover:bg-snow/90 dark:border-snow dark:text-eclipse shadow-skeuomorphic' },
      { state: 'default', variant: 'filled', class: 'bg-eclipse/10 hover:bg-eclipse/20 border-eclipse/10 text-eclipse dark:bg-snow/10 dark:hover:bg-snow/20 dark:border-snow/10 dark:text-snow' },
      { state: 'default', variant: 'outline', class: 'bg-surface hover:bg-eclipse/10 border-eclipse text-eclipse dark:hover:bg-snow/10 dark:border-snow dark:text-snow' },
      { state: 'default', variant: 'ghost', class: 'hover:bg-eclipse/10 text-eclipse dark:hover:bg-snow/10 dark:text-snow' },
      { state: 'default', variant: 'link', class: 'text-eclipse hover:text-eclipse/70 dark:text-snow dark:hover:text-snow/70' },
      // ─── state: neutral surfaces ────────────────────────────────────
      { state: 'neutral', variant: 'solid', class: 'bg-default hover:bg-default-hover border-border text-default-foreground shadow-xs-skeuomorphic' },
      { state: 'neutral', variant: 'filled', class: 'bg-surface-secondary hover:bg-surface-tertiary border-border text-foreground-primary' },
      { state: 'neutral', variant: 'outline', class: 'bg-surface hover:bg-surface-secondary border-border text-foreground-primary' },
      { state: 'neutral', variant: 'ghost', class: 'hover:bg-surface-secondary text-foreground-primary' },
      { state: 'neutral', variant: 'link', class: 'text-foreground-primary hover:text-foreground-muted' },

      // ─── state: brand ─────────────────────────────────────────────────────────
      { state: 'brand', variant: 'solid', class: 'bg-brand hover:bg-brand-hover border-brand text-brand-foreground shadow-skeuomorphic' },
      { state: 'brand', variant: 'filled', class: 'bg-brand-alt hover:bg-brand-alt-hover border-brand-alt text-brand-alt-foreground' },
      { state: 'brand', variant: 'outline', class: 'bg-surface hover:bg-brand-alt-hover border-brand text-brand-alt-foreground' },
      { state: 'brand', variant: 'ghost', class: 'hover:bg-brand-alt-hover text-brand-alt-foreground' },
      { state: 'brand', variant: 'link', class: 'text-brand-alt-foreground hover:text-brand-hover' },

      // ─── state: error ─────────────────────────────────────────────────────────
      { state: 'error', variant: 'solid', class: 'bg-error hover:bg-error-hover border-error text-error-foreground shadow-skeuomorphic' },
      { state: 'error', variant: 'filled', class: 'bg-error-alt hover:bg-error-alt-hover border-error-alt text-error-alt-foreground' },
      { state: 'error', variant: 'outline', class: 'bg-surface hover:bg-error-alt-hover border-error text-error-alt-foreground' },
      { state: 'error', variant: 'ghost', class: 'hover:bg-error-alt-hover text-error-alt-foreground' },
      { state: 'error', variant: 'link', class: 'text-error-alt-foreground hover:text-error-hover' },

      // ─── state: success ───────────────────────────────────────────────────────
      { state: 'success', variant: 'solid', class: 'bg-success hover:bg-success-hover border-success text-success-foreground shadow-skeuomorphic' },
      { state: 'success', variant: 'filled', class: 'bg-success-alt hover:bg-success-alt-hover border-success-alt text-success-alt-foreground' },
      { state: 'success', variant: 'outline', class: 'bg-surface hover:bg-success-alt-hover border-success text-success-alt-foreground' },
      { state: 'success', variant: 'ghost', class: 'hover:bg-success-alt-hover text-success-alt-foreground' },
      { state: 'success', variant: 'link', class: 'text-success-alt-foreground hover:text-success-hover' },

      // ─── state: warning ───────────────────────────────────────────────────────
      { state: 'warning', variant: 'solid', class: 'bg-warning hover:bg-warning-hover border-warning text-warning-foreground shadow-skeuomorphic' },
      { state: 'warning', variant: 'filled', class: 'bg-warning-alt hover:bg-warning-alt-hover border-warning-alt text-warning-alt-foreground' },
      { state: 'warning', variant: 'outline', class: 'bg-surface hover:bg-warning-alt-hover border-warning text-warning-alt-foreground' },
      { state: 'warning', variant: 'ghost', class: 'hover:bg-warning-alt-hover text-warning-alt-foreground' },
      { state: 'warning', variant: 'link', class: 'text-warning-alt-foreground hover:text-warning-hover' },

      // ─── state: info ──────────────────────────────────────────────────────────
      { state: 'info', variant: 'solid', class: 'bg-info hover:bg-info-hover border-info text-info-foreground shadow-skeuomorphic' },
      { state: 'info', variant: 'filled', class: 'bg-info-alt hover:bg-info-alt-hover border-info-alt text-info-alt-foreground' },
      { state: 'info', variant: 'outline', class: 'bg-surface hover:bg-info-alt-hover border-info text-info-alt-foreground' },
      { state: 'info', variant: 'ghost', class: 'hover:bg-info-alt-hover text-info-alt-foreground' },
      { state: 'info', variant: 'link', class: 'text-info-alt-foreground hover:text-info-hover' },
    ],
    defaultVariants: {
      state: 'default',
      variant: 'solid',
      size: 'md',
      radius: 'sm',
    },
  }
)
