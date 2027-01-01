'use client'

import type { CSSProperties, FC, ReactNode } from 'react'
import { useState } from 'react'
import Image from 'next/image'

import { Palette } from 'lucide-react'

import { Avatar } from '@bookie/ui/avatar'
import { Button } from '@bookie/ui/button'
import { Card } from '@bookie/ui/card'
import { Switch } from '@bookie/ui/switch'
import { Tab, Tabs } from '@bookie/ui/tabs'
import { ThemeProvider, type ThemeRadius } from '@bookie/ui/theme'
import { Toggle } from '@bookie/ui/toggle'

import { BookingTimes } from '@/components/shared/booking'
import { Section } from '@/components/shared/section'

import { useI18N } from '@/providers/i18n-provider'
import { useLook } from '@/providers/look-provider'

//#region Data

/**
 * What each kind of business starts with: its colour, the style of its name, its photo and its free times.
 */
const TRADES: Record<TradeType, { colour: ColourType; nameStyle: NameStyleType; weight: string; photo: string; times: string[] }> = {
  salon: { colour: 'purple', nameStyle: 'elegant', weight: 'font-normal', photo: 'hair', times: ['9:00', '9:45', '11:00', '13:30', '14:15', '16:00'] },
  restaurant: { colour: 'earth', nameStyle: 'elegant', weight: 'font-normal', photo: 'restaurant', times: ['12:00', '12:30', '13:30', '19:30', '20:00', '21:30'] },
  court: { colour: 'green', nameStyle: 'modern', weight: 'font-bold', photo: 'padel', times: ['8:00', '9:30', '17:00', '18:30', '20:00', '21:30'] },
  clinic: { colour: 'blue', nameStyle: 'modern', weight: 'font-medium', photo: 'clinic', times: ['8:30', '9:15', '10:00', '11:30', '14:00', '15:15'] },
}

/**
 * The value of each colour. White text is readable on all of them.
 */
const COLOURS: Record<ColourType, string> = {
  purple: '#8140c3',
  earth: '#8a3b12',
  green: '#057a39',
  blue: '#0061b8',
  black: '#18181b',
}

/**
 * The font of each style of name.
 */
const FONTS: Record<NameStyleType, string> = {
  elegant: 'font-name font-normal',
  modern: 'font-sans font-semibold',
}

/**
 * The corners of the components of the page, for each choice.
 */
const CORNERS: Record<'square' | 'soft' | 'round', ThemeRadius> = { square: 'sharp', soft: 'soft', round: 'pill' }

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
 * The panels of choices, in order. On phones they're tabs, and only one is open.
 */
const PANELS = ['layout', 'customise', 'details'] as const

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

//#region Section

/**
 * "Your page": an example booking page among three panels of choices. Every choice changes the page at once.
 * On phones one panel is open at a time, above the page, so the change is seen without scrolling.
 * A new trade brings its own colour and name style, and keeps the other choices.
 *
 * It fills the window, with its content in the middle. It's taller when the content needs more room.
 *
 * @returns The section
 */
export const YourPage: FC = () => {
  const { page: text, words } = useI18N().t
  const { look, setLook } = useLook()
  const [page, setPage] = useState(START)
  const [panel, setPanel] = useState<string>('customise')
  const closed = (name: (typeof PANELS)[number]) => (panel === name ? '' : 'max-desk:hidden')
  const change = (choice: Partial<typeof START>) => setPage((current) => ({ ...current, ...choice }))
  const colour = look.colour ?? TRADES[look.trade].colour
  const nameStyle = look.nameStyle ?? TRADES[look.trade].nameStyle

  return (
    <Section id='page' icon={Palette} badge={text.badge} title={text.title} className='flex min-h-screen items-center bg-mist tabular-nums'>
      <div className='grid grid-cols-1 overflow-hidden rounded-xl border border-separator bg-white desk:grid-cols-[270px_minmax(0,1fr)_236px]'>
        <div className='px-6 pt-5 desk:hidden'>
          <Tabs value={panel} onValueChange={setPanel} fullWidth aria-label={text.badge}>
            {PANELS.map((name) => (
              <Tab key={name} value={name} label={text[name]} />
            ))}
          </Tabs>
        </div>

        <div className={`grid gap-3.5 p-6 desk:col-span-3 desk:grid-cols-[232px_minmax(0,1fr)] desk:items-center desk:border-b desk:border-separator desk:py-4 ${closed('layout')}`}>
          <strong className='max-desk:hidden text-lg leading-normal font-semibold'>{text.layout}</strong>
          <div className='grid grid-cols-2 gap-1.5 desk:grid-cols-4'>
            {keys(LAYOUTS).map((layout) => (
              <Toggle
                key={layout}
                label={text.layouts[layout]}
                pressed={page.layout === layout}
                onPressedChange={() => change({ layout })}
                prefix={
                  <svg viewBox='0 0 40 30' fill='currentColor' aria-hidden='true' className='rtl:-scale-x-100'>
                    <path d={LAYOUTS[layout][0]} />
                    <path d={LAYOUTS[layout][1]} opacity='.35' />
                  </svg>
                }
              />
            ))}
          </div>
        </div>

        <div className={`flex flex-col gap-5 p-6 ${closed('customise')}`}>
          <strong className='max-desk:hidden text-lg leading-normal font-semibold'>{text.customise}</strong>
          <Group label={text.trade}>
            {keys(TRADES).map((trade) => (
              <Toggle key={trade} label={text.trades[trade].tab} pressed={look.trade === trade} onPressedChange={() => setLook({ trade })} />
            ))}
          </Group>
          <Group label={text.colour} className='flex gap-1.5'>
            {keys(COLOURS).map((item) => (
              <Toggle
                key={item}
                aria-label={text.colours[item]}
                pressed={colour === item}
                onPressedChange={() => setLook({ ...look, colour: item })}
                prefix={<span style={{ background: COLOURS[item] }} className='block size-4 rounded-full ring-2 ring-white' />}
              />
            ))}
          </Group>
          <Group label={text.nameStyle}>
            {keys(FONTS).map((item) => (
              <div key={item} className={`grid ${FONTS[item]}`}>
                <Toggle label={text.fonts[item]} pressed={nameStyle === item} onPressedChange={() => setLook({ ...look, nameStyle: item })} />
              </div>
            ))}
          </Group>
          <Group label={text.corners} className='grid grid-cols-3 gap-1.5'>
            {keys(CORNERS).map((corners) => (
              <Toggle key={corners} label={text.cornerNames[corners]} pressed={page.corners === corners} onPressedChange={() => change({ corners })} />
            ))}
          </Group>
        </div>

        <Preview trade={look.trade} colour={colour} nameStyle={look.nameStyle} page={page} />

        <div className={`flex flex-col gap-5 p-6 ${closed('details')}`}>
          <strong className='max-desk:hidden text-lg leading-normal font-semibold'>{text.details}</strong>
          <Group label={words.services}>
            {keys(text.lists).map((list) => (
              <Toggle key={list} label={text.lists[list]} pressed={page.list === list} onPressedChange={() => change({ list })} />
            ))}
          </Group>
          <Group label={text.cover}>
            {keys(text.covers).map((cover) => (
              <Toggle key={cover} label={text.covers[cover]} pressed={page.cover === cover} onPressedChange={() => change({ cover })} />
            ))}
          </Group>
          <Group label={text.position}>
            {keys(text.positions).map((position) => (
              <Toggle key={position} label={text.positions[position]} pressed={page.position === position} onPressedChange={() => change({ position })} />
            ))}
          </Group>
          <Group label={text.show} className='grid gap-3'>
            {keys(page.shown).map((item) => (
              <Switch key={item} label={text.shown[item]} checked={page.shown[item]} onChange={(event) => change({ shown: { ...page.shown, [item]: event.target.checked } })} state='brand' />
            ))}
          </Group>
        </div>
      </div>
    </Section>
  )
}

//#endregion

//#region Preview

/**
 * The props of {@link Preview}.
 */
type PreviewProps = {
  /**
   * The kind of business.
   */
  trade: TradeType
  /**
   * Its colour.
   */
  colour: ColourType
  /**
   * The style of its name, or the one of the trade when left out.
   */
  nameStyle?: NameStyleType
  /**
   * The other choices.
   */
  page: typeof START
}

/**
 * The booking page, with the choices applied to it.
 * Its components take the corners from the theme, and the colour of the business as their brand colour.
 * On a desktop it has the same height in every layout: the cover takes the room that is left.
 *
 * @param props - The preview's props
 * @returns The page
 */
const Preview: FC<PreviewProps> = ({ trade, colour, nameStyle, page }) => {
  const { page: text, thursday } = useI18N().t
  const business = text.trades[trade]
  const { weight, photo, times, nameStyle: ownStyle } = TRADES[trade]
  const font = nameStyle ? FONTS[nameStyle] : `${ownStyle === 'elegant' ? 'font-name' : 'font-sans'} ${weight}`
  const accent = COLOURS[colour]
  const side = page.layout === 'side'
  const centred = page.position === 'centre'
  const cards = page.list === 'cards'
  const stacked = page.layout === 'stacked'

  return (
    <ThemeProvider radius={CORNERS[page.corners]}>
      <div style={{ '--color-brand': accent } as CSSProperties} className={`flex min-w-0 border-separator max-desk:order-last max-desk:border-t desk:min-h-162 desk:border-x ${side ? 'flex-wrap content-stretch' : 'flex-col'}`}>
        <div className={`relative grid min-w-0 content-end gap-2.5 overflow-hidden bg-brand text-white transition-colors duration-200 ${side ? 'flex-[1_1_240px] p-7 max-desk:min-h-48' : 'min-h-42 grow px-6 py-7 desk:px-9'} ${centred ? 'text-center' : ''}`}>
          {page.cover === 'photo' && (
            <>
              <Image src={`/images/photo-${photo}.jpg`} alt='' fill sizes='(width < 901px) 100vw, 645px' className={`object-cover ${trade === 'salon' ? 'object-[50%_32%]' : ''}`} />
              <span className='absolute inset-0 bg-linear-to-t from-[#07101b]/85 via-[#07101b]/55 to-[#07101b]/15' />
            </>
          )}
          <div className={`relative flex gap-4 ${side ? 'flex-col' : ''} ${side && !centred ? 'items-start' : 'items-center'} ${centred ? 'justify-center' : ''}`}>
            {page.shown.logo && <Avatar alt='' fallback={business.name[0]} />}
            <span className={`min-w-0 leading-[1.05] tracking-[-0.035em] rtl:leading-[1.3] rtl:tracking-normal ${side ? 'text-3xl desk:text-4xl' : 'text-3xl desk:text-5xl'} ${font}`}>{business.name}</span>
          </div>
          {page.shown.line && <span className='relative text-lg leading-normal'>{business.line}</span>}
        </div>

        <div className={`grid min-w-0 content-start gap-x-11 gap-y-6 px-6 pt-7 pb-8 desk:px-9 ${side ? 'flex-[999_1_340px]' : ''} ${stacked ? 'grid-cols-1' : 'grid-cols-[repeat(auto-fit,minmax(min(240px,100%),1fr))]'}`}>
          <div>
            <h3 className='mb-2.5 text-lg leading-normal tracking-normal'>{business.title}</h3>
            <div className={cards ? `grid grid-cols-2 gap-2 ${stacked ? 'desk:grid-cols-3' : ''}` : ''}>
              {business.services.map(({ name, duration, price }) =>
                cards ? (
                  <div key={name} className={`grid last:odd:col-span-2 ${stacked ? 'desk:last:odd:col-span-1' : ''}`}>
                    <Card titleAs='h4' title={name} description={page.shown.durations && duration}>
                      {page.shown.prices && <span className='font-semibold text-brand'>{price}</span>}
                    </Card>
                  </div>
                ) : (
                  <div key={name} className='flex items-center justify-between gap-4 border-t border-separator py-2.5'>
                    <span>
                      <strong className='block font-medium'>{name}</strong>
                      {page.shown.durations && <span className='text-foreground-muted'>{duration}</span>}
                    </span>
                    {page.shown.prices && <span className='font-semibold text-brand'>{price}</span>}
                  </div>
                )
              )}
            </div>
          </div>
          <div className={`grid content-start gap-3 ${page.layout === 'reversed' ? '-order-1' : ''}`}>
            <h3 className='text-lg leading-normal tracking-normal'>{thursday}</h3>
            <div inert className='grid gap-3'>
              <BookingTimes times={times} chosen={times[0]} wide={stacked} />
              <Button label={text.book} state='brand' />
            </div>
            <p className='mt-0.5 min-h-10.5 text-pretty text-foreground-muted'>{business.rule}</p>
          </div>
        </div>
      </div>
    </ThemeProvider>
  )
}

//#endregion

//#region Helpers

/**
 * The props of {@link Group}.
 */
type GroupProps = {
  /**
   * What the choices are about.
   */
  label: string
  /**
   * The classes of their layout.
   */
  className?: string
  /**
   * The choices.
   */
  children: ReactNode
}

/**
 * Choices about one thing, under its name.
 *
 * @param props - The group's props
 * @returns The group
 */
const Group: FC<GroupProps> = ({ label, className = 'grid grid-cols-2 gap-1.5', children }) => {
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
