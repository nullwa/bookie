//#region Types

/**
 * A font a picture needs, and the text drawn with it.
 */
export type PictureFont = {
  /**
   * The name of its family.
   */
  family: string
  /**
   * Its weight, or its range of weights, such as `100 900`.
   */
  weight: string
  /**
   * The letters it's for, as in CSS.
   */
  range: string
  /**
   * The address of its file.
   */
  url: string
  /**
   * The letters the picture uses.
   */
  text: string
}

/**
 * What the drawing of one element carries along.
 */
type Drawing = {
  /**
   * The place of the picture in the window.
   */
  origin: DOMRect
  /**
   * The shapes to define once: clips, blurs and patterns.
   */
  defs: string[]
  /**
   * The letters written in each style, by `families|weight`.
   */
  letters: Map<string, Set<string>>
}

/**
 * A rectangle with its four corners, from the top left one, clockwise.
 */
type Box = {
  /**
   * How far it is from the left of the picture.
   */
  x: number
  /**
   * How far it is from the top of the picture.
   */
  y: number
  /**
   * Its width.
   */
  w: number
  /**
   * Its height.
   */
  h: number
  /**
   * The radius of each corner.
   */
  radii: number[]
}

//#endregion

//#region Picture

/**
 * Draws an element of the page as an SVG image, with real shapes and real text.
 * It knows what the screens use: grounds, borders, corners, shadows, icons, photos and text.
 *
 * @param element - The element
 * @returns The SVG, with `<!--fonts-->` where its fonts go, its size, and those fonts
 */
export async function toSvg(element: HTMLElement) {
  const origin = element.getBoundingClientRect()
  const drawing: Drawing = { origin, defs: [], letters: new Map() }
  const shapes = await drawElement(element, drawing)
  const [width, height] = [Math.round(origin.width), Math.round(origin.height)]
  const defs = drawing.defs.length ? `<defs>${drawing.defs.join('')}</defs>` : ''
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><!--fonts-->${defs}${shapes}</svg>\n`
  return { svg, width, height, fonts: fontsOf(drawing.letters) }
}

//#endregion

//#region Elements

/**
 * Draws an element and everything in it, in the order of the document.
 *
 * @param element - The element
 * @param drawing - The drawing it belongs to
 * @returns Its shapes
 */
async function drawElement(element: Element, drawing: Drawing): Promise<string> {
  const style = getComputedStyle(element)
  if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') return ''

  // Turned and mirrored elements are measured straight, then turned in the picture.
  const turned = element instanceof HTMLElement || element instanceof SVGElement ? turnOf(style) : null
  if (turned) {
    const own = element as HTMLElement
    const [rotate, scale] = [own.style.rotate, own.style.scale]
    own.style.rotate = 'none'
    own.style.scale = 'none'
    const box = boxOf(own, drawing)
    const [x, y] = [round(box.x + box.w / 2), round(box.y + box.h / 2)]
    const shapes = await drawElement(own, drawing)
    own.style.rotate = rotate
    own.style.scale = scale
    return `<g transform="translate(${x} ${y}) ${turned} translate(${-x} ${-y})">${shapes}</g>`
  }

  const box = boxOf(element, drawing)
  // What is only for screen readers.
  if (style.position === 'absolute' && box.w <= 1 && box.h <= 1) return ''
  if (element instanceof SVGSVGElement) return drawIcon(element, box, style)

  let shapes = await drawBox(box, style, drawing)
  if (element instanceof HTMLInputElement) return shapes + drawPlaceholder(element, box, drawing)

  let content = ''
  for (const node of element.childNodes) {
    if (node instanceof Element) content += await drawElement(node, drawing)
    else if (node instanceof Text) content += drawText(node, element, style, drawing)
  }
  const cut = style.overflowX !== 'visible' && content && (box.radii.some(Boolean) || element.scrollWidth > element.clientWidth || element.scrollHeight > element.clientHeight)
  shapes += cut ? `<g clip-path="${clip(shapeOf(box), drawing)}">${content}</g>` : content
  return style.opacity !== '1' && shapes ? `<g opacity="${style.opacity}">${shapes}</g>` : shapes
}

/**
 * Draws the box of an element: its shadows, its ground and its borders.
 *
 * @param box - The box
 * @param style - The style of the element
 * @param drawing - The drawing it belongs to
 * @returns Its shapes
 */
async function drawBox(box: Box, style: CSSStyleDeclaration, drawing: Drawing) {
  if (!box.w || !box.h) return ''
  const shape = shapeOf(box)
  const shadows = shadowsOf(style.boxShadow).toReversed()
  let shapes = ''

  for (const { x, y, blur, spread, colour } of shadows.filter((shadow) => !shadow.inset)) {
    if (!colour) continue
    const cast = shapeOf(grow({ ...box, x: box.x + x, y: box.y + y }, spread))
    if (blur) shapes += `<path d="${cast}" ${fill(colour)} filter="${blurred(blur, drawing)}"/>`
    else shapes += `<path d="${cast}${shape}" fill-rule="evenodd" ${fill(colour)}/>`
  }

  const ground = colourOf(style.backgroundColor)
  if (ground) shapes += `<path d="${shape}" ${fill(ground)}/>`
  if (style.backgroundImage.startsWith('url(')) shapes += await drawPhoto(box, style, drawing)
  if (style.backgroundImage.startsWith('repeating-linear-gradient(')) shapes += `<path d="${shape}" fill="${striped(style.backgroundImage, box, drawing)}"/>`

  for (const { x, y, blur, spread, colour } of shadows.filter((shadow) => shadow.inset)) {
    if (!colour) continue
    const hole = shapeOf(grow({ ...box, x: box.x + x, y: box.y + y }, -spread))
    const around = shapeOf(grow({ ...box, radii: [0, 0, 0, 0] }, 20))
    shapes += `<g clip-path="${clip(shape, drawing)}"><path d="${around}${hole}" fill-rule="evenodd" ${fill(colour)}${blur ? ` filter="${blurred(blur, drawing)}"` : ''}/></g>`
  }
  return shapes + drawBorders(box, style, drawing)
}

/**
 * Draws the borders of a box.
 *
 * @param box - The box
 * @param style - The style of the element
 * @param drawing - The drawing it belongs to
 * @returns One outline when the four sides are the same, and a bar for each side otherwise
 */
function drawBorders(box: Box, style: CSSStyleDeclaration, drawing: Drawing) {
  const sides = (['Top', 'Right', 'Bottom', 'Left'] as const).map((side) => ({
    width: Number.parseFloat(style[`border${side}Width`]),
    colour: colourOf(style[`border${side}Color`]),
  }))
  const [top, right, bottom, left] = sides
  if (sides.every(({ width, colour }) => !width || !colour)) return ''
  if (sides.every(({ width, colour }) => width === top.width && colour?.value === top.colour?.value && colour?.alpha === top.colour?.alpha)) {
    return `<path d="${shapeOf(grow(box, -top.width / 2))}" fill="none" ${fill(top.colour!, 'stroke')} stroke-width="${round(top.width)}"/>`
  }
  const { x, y, w, h } = box
  const bars = [
    { ...top, bar: { x, y, w, h: top.width } },
    { ...right, bar: { x: x + w - right.width, y, w: right.width, h } },
    { ...bottom, bar: { x, y: y + h - bottom.width, w, h: bottom.width } },
    { ...left, bar: { x, y, w: left.width, h } },
  ]
    .filter(({ width, colour }) => width && colour)
    .map(({ bar, colour }) => `<path d="${shapeOf({ ...bar, radii: [0, 0, 0, 0] })}" ${fill(colour!)}/>`)
    .join('')
  return box.radii.some(Boolean) ? `<g clip-path="${clip(shapeOf(box), drawing)}">${bars}</g>` : bars
}

/**
 * Copies an icon, at its place and in the colour of the text around it.
 *
 * @param icon - The icon
 * @param box - Its box
 * @param style - Its style
 * @returns The icon
 */
function drawIcon(icon: SVGSVGElement, box: Box, style: CSSStyleDeclaration) {
  const copy = icon.cloneNode(true) as SVGSVGElement
  for (const name of ['class', 'style', 'aria-hidden', 'xmlns']) copy.removeAttribute(name)
  for (const part of copy.querySelectorAll('[class]')) part.removeAttribute('class')
  for (const [name, value] of Object.entries({ x: box.x, y: box.y, width: box.w, height: box.h })) copy.setAttribute(name, String(round(value)))
  const colour = colourOf(style.color)
  if (colour) {
    copy.setAttribute('color', colour.value)
    if (colour.alpha < 1) copy.setAttribute('opacity', String(colour.alpha))
  }
  return new XMLSerializer().serializeToString(copy).replace(' xmlns="http://www.w3.org/2000/svg"', '')
}

/**
 * Draws the photo behind an element, cut and shrunk to twice the size it's shown at.
 *
 * @param box - The box of the element
 * @param style - Its style. The photo covers it
 * @param drawing - The drawing it belongs to
 * @returns The photo, inside the SVG
 */
async function drawPhoto(box: Box, style: CSSStyleDeclaration, drawing: Drawing) {
  const photo = new Image()
  photo.src = /url\("?([^")]+)/.exec(style.backgroundImage)![1]
  await photo.decode()
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(box.w * 2)
  canvas.height = Math.round(box.h * 2)
  const scale = Math.max(canvas.width / photo.naturalWidth, canvas.height / photo.naturalHeight)
  const [w, h] = [photo.naturalWidth * scale, photo.naturalHeight * scale]
  const [left, top] = style.backgroundPosition.split(' ').map((part) => Number.parseFloat(part) / 100)
  canvas.getContext('2d')!.drawImage(photo, (canvas.width - w) * left, (canvas.height - h) * top, w, h)
  const image = `<image x="${round(box.x)}" y="${round(box.y)}" width="${round(box.w)}" height="${round(box.h)}" href="${canvas.toDataURL('image/jpeg', 0.8)}"/>`
  return box.radii.some(Boolean) ? `<g clip-path="${clip(shapeOf(box), drawing)}">${image}</g>` : image
}

//#endregion

//#region Text

/**
 * Draws a text, one `<text>` per line, so the browser still joins and orders its letters.
 *
 * @param node - The text
 * @param parent - The element it's in
 * @param style - The style of that element
 * @param drawing - The drawing it belongs to
 * @returns Its lines
 */
function drawText(node: Text, parent: Element, style: CSSStyleDeclaration, drawing: Drawing) {
  const lines: { top: number; start: number; end: number }[] = []
  const range = document.createRange()
  for (const word of node.data.matchAll(/\S+/g)) {
    range.setStart(node, word.index)
    range.setEnd(node, word.index + word[0].length)
    const { top, width } = range.getBoundingClientRect()
    if (!width) continue
    const line = lines.at(-1)
    if (line && Math.abs(line.top - top) < 2) line.end = word.index + word[0].length
    else lines.push({ top, start: word.index, end: word.index + word[0].length })
  }
  const capital = parent.firstChild === node && getComputedStyle(parent, '::first-letter').textTransform === 'uppercase'
  return lines
    .map(({ start, end }, index) => {
      range.setStart(node, start)
      range.setEnd(node, end)
      let text = node.data.slice(start, end).replace(/\s+/g, ' ')
      if (style.textTransform === 'capitalize') text = text.replace(/(^|\s)\S/g, (letter) => letter.toUpperCase())
      if (capital && index === 0) text = text[0].toUpperCase() + text.slice(1)
      const place = range.getBoundingClientRect()
      const words = [...node.data.slice(start, end).matchAll(/\S+/g)].map(({ index: from, 0: word }) => {
        range.setStart(node, start + from)
        range.setEnd(node, start + from + word.length)
        return range.getBoundingClientRect().left
      })
      return drawLine(text, place, style, drawing, words)
    })
    .join('')
}

/**
 * Draws what an empty field shows.
 *
 * @param field - The field
 * @param box - Its box
 * @param drawing - The drawing it belongs to
 * @returns The text, or nothing for a checkbox
 */
function drawPlaceholder(field: HTMLInputElement, box: Box, drawing: Drawing) {
  if (!field.placeholder) return ''
  const style = getComputedStyle(field, '::placeholder')
  const { fontBoundingBoxAscent: ascent, fontBoundingBoxDescent: descent } = metricsOf(style)
  const top = drawing.origin.y + box.y + (box.h - ascent - descent) / 2
  return drawLine(field.placeholder, new DOMRect(drawing.origin.x + box.x, top, box.w, ascent + descent), style, drawing)
}

/**
 * Draws one line of text.
 *
 * @param text - The text
 * @param place - Its place in the window
 * @param style - Its style
 * @param drawing - The drawing it belongs to
 * @param words - Where each word starts in the window. An SVG spaces the words of a line a little differently
 * @returns The line
 */
function drawLine(text: string, place: DOMRect, style: CSSStyleDeclaration, drawing: Drawing, words: number[] = []) {
  const colour = colourOf(style.color)
  if (!colour) return ''
  const rtl = style.direction === 'rtl'
  const x = (rtl ? place.right : place.left) - drawing.origin.x
  const y = place.top - drawing.origin.y + Math.round(metricsOf(style).fontBoundingBoxAscent)
  const families = style.fontFamily.split(',').map((name) => name.trim().replaceAll('"', ''))
  const key = `${families.join(',')}|${style.fontWeight}`
  drawing.letters.set(key, new Set([...(drawing.letters.get(key) ?? []), ...Array.from(text)]))
  const attributes = [
    `x="${round(x)}" y="${round(y)}"`,
    `font-family="${families.map((name) => (/\s/.test(name) ? `'${name}'` : name)).join(',')}"`,
    `font-size="${round(Number.parseFloat(style.fontSize))}"`,
    style.fontWeight !== '400' && `font-weight="${style.fontWeight}"`,
    style.letterSpacing !== 'normal' && `letter-spacing="${round(Number.parseFloat(style.letterSpacing))}"`,
    style.fontVariantNumeric !== 'normal' && `style="font-variant-numeric:${style.fontVariantNumeric}"`,
    rtl && 'direction="rtl"',
    fill(colour),
  ]
  const safe = text.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  // From right to left the order of the words isn't the one of the text, so the browser places them.
  const placed = rtl || !words.length ? safe : safe.split(' ').map((word, index) => (index ? `<tspan x="${round(words[index] - drawing.origin.x)}">${word}</tspan>` : word)).join('')
  return `<text ${attributes.filter(Boolean).join(' ')}>${placed}</text>`
}

/**
 * Measures the font of a style.
 *
 * @param style - The style
 * @returns Its measures, with the height above and under the line the letters sit on
 */
function metricsOf(style: CSSStyleDeclaration) {
  BRUSH.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
  return BRUSH.measureText('x')
}

/**
 * Finds the files of the fonts a picture uses. Each letter goes to the first family that has it, as on a page.
 *
 * @param letters - The letters written in each style, by `families|weight`
 * @returns The fonts, each with its letters
 */
function fontsOf(letters: Drawing['letters']) {
  const fonts = [...document.styleSheets]
    .flatMap((sheet) => [...sheet.cssRules])
    .filter((rule) => rule instanceof CSSFontFaceRule)
    .map(({ style }) => ({
      family: style.getPropertyValue('font-family').replaceAll(/["']/g, ''),
      weight: style.getPropertyValue('font-weight') || '400',
      range: style.getPropertyValue('unicode-range'),
      url: /url\("?([^")]+\.woff2[^")]*)/.exec(style.getPropertyValue('src'))?.[1] ?? '',
      text: '',
    }))
    .filter(({ url }) => url)
  for (const [key, set] of letters) {
    const [families, value] = key.split('|')
    for (const letter of set) {
      for (const family of families.split(',')) {
        const font = fonts.find((one) => one.family === family && hasWeight(one.weight, Number(value)) && inRange(letter, one.range))
        if (!font) continue
        if (!font.text.includes(letter)) font.text += letter
        break
      }
    }
  }
  // A space alone doesn't need a font.
  return fonts.filter(({ text }) => text.trim()) satisfies PictureFont[]
}

/**
 * Checks that a font draws a weight.
 *
 * @param weight - The weight of the font, or its range of weights
 * @param value - The weight to draw
 * @returns `true` if the font has it, `false` otherwise
 */
function hasWeight(weight: string, value: number) {
  const [lightest, boldest = lightest] = weight.split(' ').map(Number)
  return value >= lightest && value <= boldest
}

/**
 * Checks that a letter is one a font is for.
 *
 * @param letter - The letter
 * @param range - The `unicode-range` of the font
 * @returns `true` if it's in the range, or if there is none, `false` otherwise
 */
function inRange(letter: string, range: string) {
  if (!range) return true
  const code = letter.codePointAt(0)!
  return range.split(',').some((part) => {
    const [from, to = from] = part
      .trim()
      .replace(/^U\+/i, '')
      .split('-')
      .map((hex) => Number.parseInt(hex, 16))
    return code >= from && code <= to
  })
}

//#endregion

//#region Helpers

/**
 * A canvas that measures fonts and reads colours.
 */
const BRUSH = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!

/**
 * Rounds a number to two decimals, which keeps the files small.
 *
 * @param value - The number
 * @returns The rounded number
 */
const round = (value: number) => Math.round(value * 100) / 100

/**
 * Reads a CSS colour, whatever way it's written.
 *
 * @param css - The colour
 * @returns The colour as `#rrggbb` and how opaque it is, or `null` if it can't be seen
 */
function colourOf(css: string) {
  BRUSH.clearRect(0, 0, 1, 1)
  BRUSH.fillStyle = css
  BRUSH.fillRect(0, 0, 1, 1)
  const [red, green, blue, alpha] = BRUSH.getImageData(0, 0, 1, 1).data
  if (!alpha) return null
  return { value: `#${[red, green, blue].map((part) => part.toString(16).padStart(2, '0')).join('')}`, alpha: round(alpha / 255) }
}

/**
 * Writes a colour as attributes.
 *
 * @param colour - The colour
 * @param name - `fill` or `stroke`
 * @returns The attributes
 */
function fill({ value, alpha }: { value: string; alpha: number }, name: 'fill' | 'stroke' = 'fill') {
  return `${name}="${value}"${alpha < 1 ? ` ${name}-opacity="${alpha}"` : ''}`
}

/**
 * Reads how an element is turned or mirrored.
 *
 * @param style - Its style
 * @returns The SVG transform, or `null` if it's straight
 */
function turnOf({ rotate, scale }: CSSStyleDeclaration) {
  const turns = [rotate !== 'none' && `rotate(${Number.parseFloat(rotate)})`, scale !== 'none' && scale !== '1' && `scale(${scale})`].filter(Boolean)
  return turns.length ? turns.join(' ') : null
}

/**
 * Measures the box of an element, from the corner of the picture.
 *
 * @param element - The element
 * @param drawing - The drawing it belongs to
 * @returns The box
 */
function boxOf(element: Element, { origin }: Drawing): Box {
  const { x, y, width: w, height: h } = element.getBoundingClientRect()
  const style = getComputedStyle(element)
  const radii = [style.borderTopLeftRadius, style.borderTopRightRadius, style.borderBottomRightRadius, style.borderBottomLeftRadius].map((radius) => Math.min(Number.parseFloat(radius) || 0, w / 2, h / 2))
  return { x: x - origin.x, y: y - origin.y, w, h, radii }
}

/**
 * Makes a box larger on every side, or smaller.
 *
 * @param box - The box
 * @param by - How much, in pixels. Less than `0` makes it smaller
 * @returns The new box
 */
function grow({ x, y, w, h, radii }: Box, by: number): Box {
  return { x: x - by, y: y - by, w: Math.max(0, w + by * 2), h: Math.max(0, h + by * 2), radii: radii.map((radius) => (radius ? Math.max(0, radius + by) : 0)) }
}

/**
 * Writes the outline of a box as a path.
 *
 * @param box - The box
 * @returns The path
 */
function shapeOf({ x, y, w, h, radii }: Box) {
  const [a, b, c, d] = radii.map(round)
  const corner = (radius: number, dx: number, dy: number) => (radius ? `a${radius} ${radius} 0 0 1 ${round(dx * radius)} ${round(dy * radius)}` : '')
  return `M${round(x + a)} ${round(y)}H${round(x + w - b)}${corner(b, 1, 1)}V${round(y + h - c)}${corner(c, -1, 1)}H${round(x + d)}${corner(d, -1, -1)}V${round(y + a)}${corner(a, 1, -1)}z`
}

/**
 * Reads the shadows of an element.
 *
 * @param css - Its `box-shadow`
 * @returns The shadows, the first one on top
 */
function shadowsOf(css: string) {
  if (css === 'none') return []
  return css.split(/,(?![^(]*\))/).map((shadow) => {
    const inset = shadow.includes('inset')
    const [x, y, blur, spread] = [...shadow.matchAll(/(-?[\d.]+)px/g)].map(([, value]) => Number(value))
    return { inset, x, y, blur, spread, colour: colourOf(shadow.replace(/-?[\d.]+px|inset/g, '').trim()) }
  })
}

/**
 * Adds a definition, once.
 *
 * @param prefix - The first letter of its name
 * @param drawing - The drawing it belongs to
 * @param write - Writes it, with its name
 * @returns The `url()` that uses it
 */
function define(prefix: string, { defs }: Drawing, write: (id: string) => string) {
  const same = defs.findIndex((def) => def === write(/id="([^"]+)"/.exec(def)![1]))
  const id = `${prefix}${same < 0 ? defs.length : same}`
  if (same < 0) defs.push(write(id))
  return `url(#${id})`
}

/**
 * Defines a clip.
 *
 * @param shape - The path to cut along
 * @param drawing - The drawing it belongs to
 * @returns The `url()` that uses it
 */
const clip = (shape: string, drawing: Drawing) => define('c', drawing, (id) => `<clipPath id="${id}"><path d="${shape}"/></clipPath>`)

/**
 * Defines the blur of a shadow.
 *
 * @param blur - The blur of the shadow in CSS, twice the one of SVG
 * @param drawing - The drawing it belongs to
 * @returns The `url()` that uses it
 */
const blurred = (blur: number, drawing: Drawing) => define('b', drawing, (id) => `<filter id="${id}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${round(blur / 2)}"/></filter>`)

/**
 * Defines the stripes of a repeated gradient, such as closed hours or the lines between hours.
 *
 * @param css - The gradient. Its colours have sharp edges
 * @param box - The box it fills
 * @param drawing - The drawing it belongs to
 * @returns The `url()` that uses it
 */
function striped(css: string, { x, y }: Box, drawing: Drawing) {
  const angle = Number(/\((-?[\d.]+)deg/.exec(css)?.[1] ?? 180)
  const stops = [...css.matchAll(/(rgba?\([^)]+\))((?: [\d.]+px)+)/g)].flatMap(([, colour, places]) => places.trim().split(' ').map((place) => ({ colour, place: Number.parseFloat(place) })))
  const size = stops.at(-1)!.place
  const bands = stops
    .slice(1)
    .map(({ colour, place }, index) => ({ colour: colourOf(colour), from: stops[index].place, to: place }))
    .filter(({ colour, from, to }) => colour && to > from)
    .map(({ colour, from, to }) => `<path d="M${from} 0H${to}V${size}H${from}z" ${fill(colour!)}/>`)
  return define('s', drawing, (id) => `<pattern id="${id}" width="${size}" height="${size}" patternUnits="userSpaceOnUse" patternTransform="translate(${round(x)} ${round(y)}) rotate(${angle - 90})">${bands.join('')}</pattern>`)
}

//#endregion
