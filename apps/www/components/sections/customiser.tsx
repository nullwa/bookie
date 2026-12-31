import { Switch } from '@bookie/ui/switch'
import { useState, type ReactNode } from 'react'
import { useT } from '@/providers/store/i18n'
import { useLook, type Colour, type NameStyle, type Trade } from '@/providers/store/look'

//#region Data

/**
 * What each kind of business starts with: its colour, the style of its name, its photo and its free times.
 */
const TRADES: Record<Trade, { colour: Colour; nameStyle: NameStyle; weight: string; photo: string; times: string[] }> = {
  salon: { colour: 'purple', nameStyle: 'elegant', weight: 'font-normal', photo: 'hair', times: ['9:00', '9:45', '11:00', '13:30', '14:15', '16:00'] },
  restaurant: { colour: 'earth', nameStyle: 'elegant', weight: 'font-normal', photo: 'restaurant', times: ['12:00', '12:30', '13:30', '19:30', '20:00', '21:30'] },
  court: { colour: 'green', nameStyle: 'modern', weight: 'font-bold', photo: 'padel', times: ['8:00', '9:30', '17:00', '18:30', '20:00', '21:30'] },
  clinic: { colour: 'blue', nameStyle: 'modern', weight: 'font-medium', photo: 'clinic', times: ['8:30', '9:15', '10:00', '11:30', '14:00', '15:15'] },
}

/**
 * The value of each colour. White text is readable on all of them.
 */
const COLOURS: Record<Colour, string> = {
  purple: '#8140c3',
  earth: '#8a3b12',
  green: '#057a39',
  blue: '#0061b8',
  black: '#18181b',
}

/**
 * The font of each style of name.
 */
const FONTS: Record<NameStyle, string> = {
  elegant: 'font-name font-normal',
  modern: 'font-sans font-semibold',
}

/**
 * The radius of the buttons, the logo and the cards for each choice of corners.
 */
const CORNERS = {
  square: { button: 0, logo: 0, card: 0 },
  soft: { button: 8, logo: 12, card: 8 },
  round: { button: 99, logo: 99, card: 16 },
}

/**
 * The drawing of each layout, in a box of 40 by 30: the cover, then what follows it.
 */
const LAYOUTS = {
  classic: ['M0 0h40v10H0z', 'M0 13h18v17H0zM21 13h19v17H21z'],
  side: ['M0 0h14v30H0z', 'M17 0h23v13H17zM17 16h23v14H17z'],
  reversed: ['M0 0h40v10H0z', 'M0 13h12v17H0zM15 13h25v4H15zM15 19.5h25v4H15zM15 26h25v4H15z'],
  stacked: ['M0 0h40v10H0z', 'M0 13h40v7H0zM0 23h40v7H0z'],
}

/**
 * The page before the visitor changes it.
 */
const START = {
  layout: 'classic' as keyof typeof LAYOUTS,
  corners: 'soft' as keyof typeof CORNERS,
  list: 'list' as 'list' | 'cards',
  cover: 'photo' as 'colour' | 'photo',
  position: 'start' as 'start' | 'centre',
  shown: { logo: true, line: true, durations: true, prices: true },
}

//#endregion

//#region Customiser

/**
 * A booking page between two panels of choices. Every choice changes the page at once.
 * A new trade brings its own colour and name style, and keeps the other choices.
 *
 * @returns The choices and the page
 */
export function Customiser() {
  const { page: text, words } = useT()
  const [look, setLook] = useLook()
  const [page, setPage] = useState(START)
  const change = (choice: Partial<typeof START>) => setPage((current) => ({ ...current, ...choice }))
  const colour = look.colour ?? TRADES[look.trade].colour
  const nameStyle = look.nameStyle ?? TRADES[look.trade].nameStyle

  return (
    <div className='grid grid-cols-1 overflow-hidden rounded-xl border border-separator bg-white desk:grid-cols-[270px_minmax(0,1fr)_236px]'>
      <div className='grid gap-3.5 border-b border-separator p-6 desk:col-span-3 desk:grid-cols-[200px_minmax(0,1fr)] desk:items-center desk:py-4'>
        <strong className='text-lg leading-normal font-semibold'>{text.layout}</strong>
        <div className='grid grid-cols-2 gap-1.5 desk:grid-cols-4'>
          {keys(LAYOUTS).map((layout) => (
            <Option key={layout} chosen={page.layout === layout} onChoose={() => change({ layout })} className='flex min-h-14 items-center gap-3 px-3 py-2 text-start'>
              <svg width='40' height='30' viewBox='0 0 40 30' fill='currentColor' aria-hidden='true' className='flex-none rtl:-scale-x-100'>
                <path d={LAYOUTS[layout][0]} />
                <path d={LAYOUTS[layout][1]} opacity='.35' />
              </svg>
              {text.layouts[layout]}
            </Option>
          ))}
        </div>
      </div>

      <div className='flex flex-col gap-5 p-6'>
        <strong className='text-lg leading-normal font-semibold'>{text.customise}</strong>
        <Group label={text.trade}>
          {keys(TRADES).map((trade) => (
            <Option key={trade} chosen={look.trade === trade} onChoose={() => setLook({ trade })}>
              {text.trades[trade].tab}
            </Option>
          ))}
        </Group>
        <Group label={text.colour} className='-ms-1.75 -mt-1 flex'>
          {keys(COLOURS).map((item) => (
            <button
              key={item}
              type='button'
              aria-label={text.colours[item]}
              aria-pressed={colour === item}
              onClick={() => setLook({ ...look, colour: item })}
              className='group grid size-11 cursor-pointer place-items-center transition-[scale] duration-150 ease-soft motion-safe:active:scale-97'>
              <span style={{ background: COLOURS[item] }} className='block size-7 rounded-full shadow-[0_0_0_3px_#fff,0_0_0_5px_transparent] group-aria-pressed:shadow-[0_0_0_3px_#fff,0_0_0_5px_#18181b]' />
            </button>
          ))}
        </Group>
        <Group label={text.nameStyle}>
          {keys(FONTS).map((item) => (
            <button
              key={item}
              type='button'
              aria-pressed={nameStyle === item}
              onClick={() => setLook({ ...look, nameStyle: item })}
              className={`min-h-11 cursor-pointer rounded-lg border border-[#dddee0] text-lg transition-[scale,background-color,border-color] duration-150 ease-soft select-none motion-safe:active:scale-97 aria-pressed:border-eclipse not-aria-pressed:hover:bg-[#f5f5f5] ${FONTS[item]}`}>
              {text.fonts[item]}
            </button>
          ))}
        </Group>
        <Group label={text.corners} className='grid grid-cols-3 gap-1.5'>
          {keys(CORNERS).map((corners) => (
            <Option key={corners} chosen={page.corners === corners} onChoose={() => change({ corners })} radius={CORNERS[corners].button}>
              {text.cornerNames[corners]}
            </Option>
          ))}
        </Group>
      </div>

      <Preview trade={look.trade} colour={colour} nameStyle={look.nameStyle} page={page} />

      <div className='flex flex-col gap-5 p-6 max-desk:border-t max-desk:border-separator'>
        <strong className='text-lg leading-normal font-semibold'>{text.details}</strong>
        <Group label={words.services}>
          {keys(text.lists).map((list) => (
            <Option key={list} chosen={page.list === list} onChoose={() => change({ list })}>
              {text.lists[list]}
            </Option>
          ))}
        </Group>
        <Group label={text.cover}>
          {keys(text.covers).map((cover) => (
            <Option key={cover} chosen={page.cover === cover} onChoose={() => change({ cover })}>
              {text.covers[cover]}
            </Option>
          ))}
        </Group>
        <Group label={text.position}>
          {keys(text.positions).map((position) => (
            <Option key={position} chosen={page.position === position} onChoose={() => change({ position })}>
              {text.positions[position]}
            </Option>
          ))}
        </Group>
        <Group label={text.show} className='-mt-1 grid gap-x-8'>
          {keys(page.shown).map((item) => (
            <Switch
              key={item}
              label={text.shown[item]}
              checked={page.shown[item]}
              onChange={(event) => change({ shown: { ...page.shown, [item]: event.target.checked } })}
              placement='end'
              state='brand'
              size='lg'
              radius='rounded'
              // The design has a darker track when off, and lighter labels, than the library.
              className='min-h-11 w-full items-center border-b border-hairline [--color-separator-secondary:#8a8a93] [--color-separator-tertiary:#77777f] [--font-weight-medium:400]'
            />
          ))}
        </Group>
      </div>
    </div>
  )
}

//#endregion

//#region Preview

/**
 * The booking page, with the choices applied to it.
 *
 * @param props - The preview's props
 * @param props.trade - The kind of business
 * @param props.colour - Its colour
 * @param props.nameStyle - The style of its name, or the one of the trade when left out
 * @param props.page - The other choices
 * @returns The page
 */
function Preview({ trade, colour, nameStyle, page }: { trade: Trade; colour: Colour; nameStyle?: NameStyle; page: typeof START }) {
  const { page: text, thursday } = useT()
  const business = text.trades[trade]
  const { weight, photo, times, nameStyle: ownStyle } = TRADES[trade]
  const font = nameStyle ? FONTS[nameStyle] : `${ownStyle === 'elegant' ? 'font-name' : 'font-sans'} ${weight}`
  const corners = CORNERS[page.corners]
  const accent = COLOURS[colour]
  const side = page.layout === 'side'
  const centred = page.position === 'centre'
  const cards = page.list === 'cards'

  return (
    <div className={`flex min-w-0 flex-wrap border-separator max-desk:border-t desk:border-x ${side ? 'content-stretch' : 'content-start'}`}>
      <div style={{ background: accent }} className={`relative grid min-w-0 gap-2.5 overflow-hidden text-white transition-colors duration-200 ${side ? 'flex-[1_1_240px] content-end p-7' : 'flex-[1_1_100%] px-9 pt-11.5 pb-10'} ${centred ? 'text-center' : ''}`}>
        {page.cover === 'photo' && (
          <>
            <img src={`/images/photo-${photo}.jpg`} alt='' loading='lazy' className={`absolute inset-0 size-full object-cover ${trade === 'salon' ? 'object-[50%_32%]' : ''}`} />
            <span className='absolute inset-0 bg-[#07101b]/60' />
          </>
        )}
        <div className={`relative flex gap-4 ${side ? 'flex-col' : ''} ${side && !centred ? 'items-start' : 'items-center'} ${centred ? 'justify-center' : ''}`}>
          {page.shown.logo && (
            <span aria-hidden='true' style={{ color: accent, borderRadius: corners.logo }} className={`grid size-13.5 flex-none place-items-center bg-white text-3xl leading-none ${font}`}>
              {business.name[0]}
            </span>
          )}
          <span className={`min-w-0 leading-[1.05] tracking-[-0.035em] rtl:leading-[1.3] rtl:tracking-normal ${side ? 'text-3xl desk:text-4xl' : 'text-3xl desk:text-5xl'} ${font}`}>{business.name}</span>
        </div>
        {page.shown.line && <span className='relative text-lg leading-normal'>{business.line}</span>}
      </div>

      <div className={`grid min-w-0 content-start gap-x-11 gap-y-6 px-9 pt-7.5 pb-9.5 ${side ? 'flex-[999_1_340px]' : 'flex-[1_1_100%]'} ${page.layout === 'stacked' ? 'grid-cols-1' : 'grid-cols-[repeat(auto-fit,minmax(min(240px,100%),1fr))]'}`}>
        <div>
          <h3 className='mb-2.5 text-lg leading-normal tracking-normal'>{business.title}</h3>
          <div className={cards ? 'grid grid-cols-[repeat(auto-fit,minmax(min(120px,100%),1fr))] gap-2' : ''}>
            {business.services.map(({ name, duration, price }) => (
              <div key={name} style={{ borderRadius: cards ? corners.card : 0 }} className={`flex justify-between border-separator py-3.25 ${cards ? 'flex-col items-start gap-2 border px-3.25' : 'items-center gap-4 border-t'}`}>
                <span>
                  <strong className='block font-medium'>{name}</strong>
                  {page.shown.durations && <span className='text-foreground-muted'>{duration}</span>}
                </span>
                {page.shown.prices && (
                  <span style={{ color: accent }} className='font-semibold'>
                    {price}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
        <div className={`grid content-start gap-3 text-center font-medium ${page.layout === 'reversed' ? '-order-1' : ''}`}>
          <h3 className='text-start text-lg leading-normal tracking-normal'>{thursday}</h3>
          <div className='grid grid-cols-3 gap-1.75'>
            {times.map((time) => (
              <span key={time} style={{ borderRadius: corners.button }} className='border border-[#dddee0] py-2.5'>
                {time}
              </span>
            ))}
          </div>
          <span style={{ background: accent, borderRadius: corners.button }} className='p-3 text-white transition-colors duration-200'>
            {text.book}
          </span>
          <p className='mt-0.5 min-h-10.5 text-start font-normal text-pretty text-foreground-muted'>{business.rule}</p>
        </div>
      </div>
    </div>
  )
}

//#endregion

//#region Helpers

/**
 * A choice among a few. It's black when chosen.
 *
 * @param props - The option's props
 * @param props.chosen - Whether it's the current choice
 * @param props.onChoose - Called when it's pressed
 * @param props.radius - Its corners, in pixels
 * @param props.className - The classes of its size and content
 * @param props.children - Its label
 * @returns The button
 */
function Option({ chosen, onChoose, radius = 8, className = 'min-h-11 px-1', children }: { chosen: boolean; onChoose: () => void; radius?: number; className?: string; children: ReactNode }) {
  return (
    <button
      type='button'
      aria-pressed={chosen}
      onClick={onChoose}
      style={{ borderRadius: radius }}
      className={`cursor-pointer border border-edge bg-white font-medium transition-[scale,background-color,border-color,color] duration-150 ease-soft select-none motion-safe:active:scale-97 aria-pressed:border-eclipse aria-pressed:bg-eclipse aria-pressed:text-snow not-aria-pressed:hover:bg-[#f5f5f5] ${className}`}>
      {children}
    </button>
  )
}

/**
 * Choices about one thing, under its name.
 *
 * @param props - The group's props
 * @param props.label - What the choices are about
 * @param props.className - The classes of their layout
 * @param props.children - The choices
 * @returns The group
 */
function Group({ label, className = 'grid grid-cols-2 gap-1.5', children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <fieldset className='min-w-0'>
      <legend className='mb-2 text-foreground-muted'>{label}</legend>
      <div className={className}>{children}</div>
    </fieldset>
  )
}

/**
 * Lists the keys of an object with their exact type.
 *
 * @param object - The object
 * @returns Its keys, in order
 */
function keys<Key extends string>(object: Record<Key, unknown>) {
  return Object.keys(object) as Key[]
}

//#endregion
