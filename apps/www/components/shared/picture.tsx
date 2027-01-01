import { useI18N } from '@/providers/i18n-provider'
import SIZES from '@/config/picture-sizes.json'

/**
 * A screen of the product, as an SVG image in the language of the page.
 * It says nothing to screen readers: the words around it already do. Windows under 640px get the one drawn for phones.
 *
 * @param props - The picture's props
 * @param props.name - The name of the screen
 * @param props.eager - Whether it's downloaded with the page. It waits until it's nearly in view otherwise
 * @param props.className - More classes. It has its own size when left out, or less if there is no room
 * @returns The picture
 */
export function Picture({ name, eager = false, className = '' }: { name: PictureName; eager?: boolean; className?: string }) {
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
