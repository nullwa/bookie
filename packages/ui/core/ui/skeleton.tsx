'use client'

import { type ComponentProps, type FC, type ReactNode, useEffect, useRef } from 'react'
import { useRadius, useSize } from '../utils/theme'
import { tm, cva, type VariantProps } from '../utils/tw-merge'

/**
 * // core/ui/skeleton.tsx
 * Figma source: → Skeleton;
 *
 * A grey stand-in for content that is still loading, drawn in the shape it will take, so the
 * page doesn't jump when the content arrives. Three shapes: a block, lines of text sized to the
 * real text's line height, and a circle sized like an Avatar. Wrap real content and pass
 * `loading` to get a stand-in of exactly its size.
 *
 * Skeletons are hidden from screen readers: mark the region that is loading with `aria-busy`.
 * The animation runs from the Web Animations API, timed from the page's start, so every
 * skeleton on the page pulses or shines in step. With reduced motion they stay still.
 */
const Skeleton: FC<Props> = ({ shape = 'block', lines = 1, loading = true, animation = 'pulse', size, radius, className, children, ...rest }) => {
  size = useSize(size)
  // a block is often large: a `pill` theme rounds it, but doesn't make it an oval
  const themed = useRadius(undefined, 'lg')
  radius ??= themed
  const root = useRef<HTMLDivElement>(null)
  const wraps = children !== undefined

  useEffect(() => {
    const el = root.current
    if (!el || animation === 'none' || !loading || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const bones = [...el.querySelectorAll<HTMLElement>('[data-bone]'), ...(el.hasAttribute('data-bone') ? [el] : [])]
    const anims = bones.map((bone) => {
      const anim = animation === 'shimmer' ? bone.animate(SHINE, { duration: 1800, iterations: Infinity, easing: 'ease-in-out' }) : bone.animate(PULSE, { duration: 2000, iterations: Infinity, easing: 'ease-in-out' })
      // timed from the page's start, not the mount, so skeletons that appear later stay in step
      anim.startTime = 0
      return anim
    })
    return () => anims.forEach((a) => a.cancel())
  }, [animation, loading, shape, lines])

  // done loading: the content, untouched
  if (wraps && !loading) return <>{children}</>

  const bone = tm(styles({ radius: shape === 'circle' ? 'rounded' : radius }), animation === 'shimmer' && SHIMMER)

  // a stand-in exactly the size of its content, which stays in the layout but can't be seen, read or reached
  if (wraps)
    return (
      <div ref={root} data-slot='skeleton' data-bone aria-hidden='true' className={tm(bone, 'w-fit max-w-full', className)} {...rest}>
        <div inert className='invisible'>
          {children}
        </div>
      </div>
    )

  if (shape === 'text')
    return (
      <div ref={root} data-slot='skeleton' aria-hidden='true' className={tm('flex w-full flex-col', TEXT[size ?? 'md'], className)} {...rest}>
        {Array.from({ length: Math.max(1, lines) }, (_, i) => (
          // each line is one line-height tall, the bar inside it the height of the letters
          <div key={i} className='flex h-lh items-center'>
            <div data-bone className={tm(bone, 'h-[0.7em]', lines > 1 && i === lines - 1 ? 'w-3/5' : 'w-full')} />
          </div>
        ))}
      </div>
    )

  return <div ref={root} data-slot='skeleton' data-bone aria-hidden='true' className={tm(bone, shape === 'circle' ? CIRCLE[size ?? 'md'] : 'h-24 w-full', className)} {...rest} />
}
Skeleton.displayName = 'Skeleton'
export { Skeleton }

// types
type Props = Omit<ComponentProps<'div'>, 'children'> &
  VariantProps<typeof styles> & {
    /** `block` fills its width at 96px tall (set both with `className`); `text` draws lines; `circle` is round, for avatars */
    shape?: 'block' | 'text' | 'circle'
    /** how many lines a `text` skeleton draws; with more than one, the last is shorter */
    lines?: number
    /** sizes `text` lines to 12, 14 or 16px text, and a `circle` to an Avatar of the same size */
    size?: 'sm' | 'md' | 'lg'
    /** `pulse` fades in and out, `shimmer` sweeps a light across, `none` stays still */
    animation?: 'pulse' | 'shimmer' | 'none'
    /** with children: shows the stand-in while true, the children once false */
    loading?: boolean
    /** real content to measure: the skeleton takes its exact size while `loading` */
    children?: ReactNode
  }

// consts
const PULSE: Keyframe[] = [{ opacity: 1 }, { opacity: 0.45 }, { opacity: 1 }]
/** the light enters off the left edge and leaves off the right: with a half-width gradient, -100% to 200% */
const SHINE: Keyframe[] = [{ backgroundPosition: '-100% 0' }, { backgroundPosition: '200% 0' }]

/** a line box per text size, so a paragraph of skeleton lines is as tall as the paragraph */
const TEXT = { sm: 'text-sm', md: 'text-base', lg: 'text-lg' }
/** the Avatar sizes */
const CIRCLE = { sm: 'size-7', md: 'size-8', lg: 'size-9' }

// styles
const styles = cva('block shrink-0 bg-surface-tertiary', {
  variants: {
    radius: {
      none: 'rounded-none',
      sm: 'rounded-sm',
      md: 'rounded-md',
      lg: 'rounded-lg',
      rounded: 'rounded-full',
    },
  },
  defaultVariants: { radius: 'sm' },
})

/** a soft band of light, half the bone's width, moved by the animation */
const SHIMMER = 'bg-linear-90 from-transparent via-white/70 to-transparent bg-size-[50%_100%] bg-no-repeat bg-position-[-100%_0] dark:via-white/7'
