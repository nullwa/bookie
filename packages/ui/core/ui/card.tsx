'use client'

import { type ComponentProps, type FC, type ReactNode, useId } from 'react'
import { useRadius, useSize } from '../utils/theme'
import { cva, tm, type VariantProps } from '../utils/tw-merge'

/**
 * // core/ui/card.tsx
 * Figma source: → Card;
 *
 * A box that groups one subject: a picture, a title, a few lines and its actions. Pass the parts
 * as props, or only `children` for a plain box.
 *
 * With `href` the whole card is one link: the title is the link, stretched over the card, so a
 * screen reader hears its name once and the card reads as one target. Controls in `action` or
 * `footer` sit above the link and stay clickable on their own; the space around them is still the link.
 */
const Card: FC<Props> = ({ media, title, description, action, footer, href, titleAs: Heading = 'h3', children, variant, size, radius, className, ...rest }) => {
  size = useSize(size)
  radius = useRadius(radius, 'lg')
  const id = useId()
  const titleId = `${id}-title`
  const descriptionId = `${id}-description`
  const head = title || description || action
  const pad = PAD[size ?? 'md']

  return (
    <div
      data-slot='card'
      data-link={!!href}
      // a linked card is named by its link; a plain one is a group named by its title
      role={title && !href ? 'group' : undefined}
      aria-labelledby={title && !href ? titleId : undefined}
      aria-describedby={description && !href ? descriptionId : undefined}
      className={tm(styles({ variant, size, radius }), className)}
      {...rest}>
      {media && (
        <div data-slot='card-media' className='overflow-hidden [&>img]:block [&>img]:w-full [&>img]:object-cover [&>img]:transition-transform [&>img]:duration-300 in-data-[link=true]:group-hover/card:[&>img]:scale-[1.02] motion-reduce:[&>img]:transition-none'>
          {media}
        </div>
      )}
      {head && (
        <div data-slot='card-header' className={tm('flex items-start gap-3', pad.x, pad.top, !children && !footer && pad.bottom)}>
          <div className='flex min-w-0 flex-1 flex-col gap-1'>
            {title && (
              <Heading id={titleId} className={tm('font-semibold text-foreground-primary', TITLE[size ?? 'md'])}>
                {href ?
                  <a href={href} className='outline-none after:absolute after:inset-0 after:content-[""]'>
                    {title}
                  </a>
                : title}
              </Heading>
            )}
            {description && (
              <p id={descriptionId} className='text-base text-foreground-muted'>
                {description}
              </p>
            )}
          </div>
          {action && <div className='[&_:is(a,button,input,select,textarea,[tabindex])]:relative [&_:is(a,button,input,select,textarea,[tabindex])]:z-1 -me-1.5 -mt-1 flex shrink-0 items-center gap-1'>{action}</div>}
        </div>
      )}
      {children && (
        <div data-slot='card-body' className={tm('flex-1 text-base text-foreground-primary', pad.x, head ? pad.gap : pad.top, !footer && pad.bottom)}>
          {children}
        </div>
      )}
      {footer && (
        <div data-slot='card-footer' className={tm('[&_:is(a,button,input,select,textarea,[tabindex])]:relative [&_:is(a,button,input,select,textarea,[tabindex])]:z-1 mt-auto flex flex-wrap items-center gap-2', pad.x, pad.gap, pad.bottom)}>
          {footer}
        </div>
      )}
    </div>
  )
}
Card.displayName = 'Card'
export { Card }

// types
type Props = Omit<ComponentProps<'div'>, 'title'> &
  VariantProps<typeof styles> & {
    /** a picture or video at the top, edge to edge */
    media?: ReactNode
    /** the card's heading, which also names it for screen readers */
    title?: ReactNode
    /** a line under the title */
    description?: ReactNode
    /** a button or menu at the top end, beside the title */
    action?: ReactNode
    /** actions at the bottom, such as a link or a button */
    footer?: ReactNode
    /** makes the whole card a link to this address */
    href?: string
    /** the title's heading level, to fit the page's outline */
    titleAs?: 'h2' | 'h3' | 'h4' | 'p'
  }

// consts
const PAD = {
  sm: { x: 'px-3', top: 'pt-3', bottom: 'pb-3', gap: 'pt-2' },
  md: { x: 'px-4', top: 'pt-4', bottom: 'pb-4', gap: 'pt-3' },
  lg: { x: 'px-6', top: 'pt-6', bottom: 'pb-6', gap: 'pt-4' },
}
const TITLE = { sm: 'text-base', md: 'text-base', lg: 'text-lg' }

// styles
/** a linked card answers the pointer with a darker border and a 2px lift, and shows the focus ring around the whole card */
const styles = cva(
  [
    'group/card relative flex flex-col overflow-hidden text-foreground-primary',
    'data-[link=true]:transition-[border-color,translate,box-shadow] data-[link=true]:duration-150 motion-safe:data-[link=true]:hover:-translate-y-0.5',
    'has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-2 has-[a:focus-visible]:outline-eclipse dark:has-[a:focus-visible]:outline-snow',
  ],
  {
    variants: {
      variant: {
        outline: 'border border-border bg-surface data-[link=true]:hover:border-foreground-muted',
        filled: 'border border-transparent bg-surface-secondary data-[link=true]:hover:border-border',
        elevated: 'border border-border bg-surface shadow-sm data-[link=true]:hover:shadow-md',
      },
      size: { sm: 'text-sm', md: null, lg: null },
      radius: { none: 'rounded-none', sm: 'rounded-sm', md: 'rounded-md', lg: 'rounded-xl' },
    },
    defaultVariants: { variant: 'outline', size: 'md', radius: 'sm' },
  }
)
