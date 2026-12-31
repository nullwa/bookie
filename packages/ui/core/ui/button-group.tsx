'use client'

import { useMemo, type ComponentProps, type FC } from 'react'
import { useRadius } from '../utils/theme'
import { tm, cva, type VariantProps } from '../utils/tw-merge'

import { ButtonContext, type ButtonDefaults } from './button'

/**
 * // core/ui/button-group.tsx
 * Figma source: → Button Group
 *
 * Joins related buttons into one control: inner corners are squared, touching borders collapse,
 * and `size`, `state` and `variant` are passed down as defaults (a button's own prop still wins).
 */
const ButtonGroup: FC<Props> = ({ orientation = 'horizontal', radius, size, state, variant, className, children, ...rest }) => {
  radius = useRadius(radius)
  const shared = useMemo(() => ({ size, state, variant, grouped: true }), [size, state, variant])

  return (
    <ButtonContext.Provider value={shared}>
      <div role='group' data-orientation={orientation} className={tm(styles({ orientation, radius }), className)} {...rest}>
        {children}
      </div>
    </ButtonContext.Provider>
  )
}
ButtonGroup.displayName = 'ButtonGroup'
export { ButtonGroup }

// types
type Props = ComponentProps<'div'> &
  VariantProps<typeof styles> &
  ButtonDefaults & {
    /** accessible name for the group, e.g. 'Text alignment' */
    'aria-label'?: string
  }

// styles
const styles = cva(
  [
    'inline-flex isolate w-fit',
    // every inner corner is square; the outer ones get the group radius below
    '*:rounded-none',
    // a button in a wrapper, such as a popover's trigger, takes the corners given to the wrapper
    '[&>*>button]:rounded-[inherit]',
    // the hovered or focused button sits on top so its full border and focus ring show
    '*:hover:z-10 *:focus-visible:z-20',
  ],
  {
    variants: {
      orientation: {
        // touching borders collapse into one line
        horizontal: 'flex-row *:not-first:-ms-px',
        vertical: 'flex-col *:not-first:-mt-px *:w-full',
      },
      radius: { none: null, sm: null, md: null, lg: null, rounded: null },
    },
    compoundVariants: [
      { orientation: 'horizontal', radius: 'sm', class: '*:first:rounded-s-sm *:last:rounded-e-sm' },
      { orientation: 'horizontal', radius: 'md', class: '*:first:rounded-s-md *:last:rounded-e-md' },
      { orientation: 'horizontal', radius: 'lg', class: '*:first:rounded-s-lg *:last:rounded-e-lg' },
      { orientation: 'horizontal', radius: 'rounded', class: '*:first:rounded-s-full *:last:rounded-e-full' },
      { orientation: 'vertical', radius: 'sm', class: '*:first:rounded-t-sm *:last:rounded-b-sm' },
      { orientation: 'vertical', radius: 'md', class: '*:first:rounded-t-md *:last:rounded-b-md' },
      { orientation: 'vertical', radius: 'lg', class: '*:first:rounded-t-lg *:last:rounded-b-lg' },
      // a pill cannot stack, so a vertical group rounds to lg
      { orientation: 'vertical', radius: 'rounded', class: '*:first:rounded-t-lg *:last:rounded-b-lg' },
    ],
    defaultVariants: {
      orientation: 'horizontal',
      radius: 'sm',
    },
  }
)
