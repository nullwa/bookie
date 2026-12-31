'use client'

import { type ComponentProps, useState, type FC } from 'react'
import { useRadius, useSize } from '../utils/theme'
import { tm, cva, type VariantProps } from '../utils/tw-merge'

/**
 * // core/ui/avatar.tsx
 * Figma source: → Avatar;
 *
 * Renders a photo when `src` is given, otherwise centered initials on a
 * tinted disc. The tint also shows behind the photo while it loads.
 */
const Avatar: FC<Props> = ({ src, fallback, alt, size, radius, className, ...rest }) => {
  size = useSize(size)
  radius = useRadius(radius)
  // Track which src failed (not a boolean) so a new src gets a fresh attempt.
  const [failedSrc, setFailedSrc] = useState<string>()
  const showImage = !!src && failedSrc !== src

  return (
    <div data-slot='avatar' className={tm(styles({ size, radius }), className)} {...rest}>
      {showImage ?
        <img data-slot='avatar-image' src={src} alt={alt} draggable={false} onError={() => setFailedSrc(src)} className='size-full object-cover' />
      : <div data-slot='avatar-fallback' role='img' aria-label={alt} className='flex size-full items-center justify-center'>
          {fallback}
        </div>
      }
    </div>
  )
}
Avatar.displayName = 'Avatar'
export { Avatar }

// types
type Props = Omit<ComponentProps<'div'>, 'children'> &
  VariantProps<typeof styles> & {
    src?: string
    alt: string
    fallback: string
  }

// styles
const styles = cva(
  [
    'relative select-none shrink-0 overflow-hidden',
    'flex items-center justify-center leading-none font-medium',
    'bg-default text-default-foreground',
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-eclipse dark:focus-visible:outline-snow',
  ],
  {
    variants: {
      size: {
        sm: 'size-7 text-xs',
        md: 'size-8 text-sm',
        lg: 'size-9 text-base',
      },
      radius: {
        none: 'rounded-none',
        sm: 'rounded-sm',
        md: 'rounded-md',
        lg: 'rounded-lg',
        rounded: 'rounded-full',
      },
    },
    defaultVariants: {
      size: 'md',
      radius: 'sm',
    },
  }
)
