import type { FC } from 'react'

import SIZES from '@/constants/picture-sizes.json'

import { useI18N } from '@/providers/i18n-provider'

/**
 * The props of {@link Picture}.
 */
interface ComponentProps {
  /**
   * The name of the screen.
   */
  name: PictureName
  /**
   * Whether it's downloaded with the page. It waits until it's nearly in view otherwise.
   */
  eager?: boolean
  /**
   * More classes. It has its own size when left out, or less if there is no room.
   */
  className?: string
}

/**
 * A screen of the product, as an SVG image in the language of the page.
 * It says nothing to screen readers: the words around it already do. Windows under 640px get the one drawn for phones.
 *
 * @param props - The picture's props
 * @returns The picture
 */
export const Picture: FC<ComponentProps> = ({ name, eager = false, className = '' }) => {
  const { lang } = useI18N()
  const [width, height] = SIZES[`${lang}/${name}`]
  const [phoneWidth, phoneHeight] = SIZES[`${lang}/${name}-phone`]
  return (
    <picture>
      <source media='(width < 640px)' srcSet={`/images/screens/${lang}/${name}-phone.svg`} width={phoneWidth} height={phoneHeight} />
      <img src={`/images/screens/${lang}/${name}.svg`} alt='' width={width} height={height} loading={eager ? 'eager' : 'lazy'} draggable={false} className={`mx-auto ${className}`} />
    </picture>
  )
}

/**
 * The name of a screen, as in `picture-sizes.json`.
 */
export type PictureName =
  keyof typeof SIZES extends infer File ?
    File extends `fr/${infer Name}` ?
      Name extends `${string}-phone` ?
        never
      : Name
    : never
  : never
