import '../globals.css'
import { ThemeProvider } from '@bookie/ui/theme'
import type { ComponentType } from 'react'
import { createRoot } from 'react-dom/client'
import { FORMATS, toLocale } from '@/i18n'
import { I18nProvider } from '@/providers/i18n-provider'
import { BookingPage, Messages } from './screens/before-after'
import { Closing } from './screens/closing'
import { Bookings, Closure, Night, Reminder, Team } from './screens/features'
import { Hero } from './screens/hero'
import { Answer, Notices, Services, Times } from './screens/steps'
import { toSvg } from './to-svg'

//#region Screens

/**
 * The screens to draw, by the name of their file.
 * `widths` are those they have on the page, in pixels: in a window of 1440, then on a phone of 390.
 */
const SCREENS: Record<string, { Screen: ComponentType; widths: [number, number] }> = {
  hero: { Screen: Hero, widths: [1138, 328] },
  messages: { Screen: Messages, widths: [574, 340] },
  'booking-page': { Screen: BookingPage, widths: [574, 340] },
  services: { Screen: Services, widths: [372, 294] },
  times: { Screen: Times, widths: [372, 294] },
  answer: { Screen: Answer, widths: [372, 294] },
  notices: { Screen: Notices, widths: [372, 294] },
  bookings: { Screen: Bookings, widths: [766, 340] },
  night: { Screen: Night, widths: [382, 340] },
  team: { Screen: Team, widths: [382, 340] },
  reminder: { Screen: Reminder, widths: [382, 340] },
  closure: { Screen: Closure, widths: [382, 340] },
  closing: { Screen: Closing, widths: [520, 342] },
}

//#endregion

//#region Page

/**
 * The language of the screens, from `?lang=` in the address.
 */
const lang = toLocale(new URLSearchParams(location.search).get('lang') ?? '')

/**
 * Whether the window is a phone's. It's a desktop's otherwise.
 */
const phone = innerWidth < 640

document.documentElement.lang = lang
document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'

createRoot(document.querySelector('#root')!).render(
  <ThemeProvider size='normal' radius='soft' locale={FORMATS[lang]}>
    <I18nProvider lang={lang}>
      {Object.entries(SCREENS).map(([name, { Screen, widths }]) => (
        <div key={name} data-screen={name} style={{ width: widths[phone ? 1 : 0] }}>
          <Screen />
        </div>
      ))}
    </I18nProvider>
  </ThemeProvider>
)

//#endregion

//#region Drawing

/**
 * Draws every screen of the page, once its fonts are there and nothing moves.
 * `draw.ts` calls it from outside.
 *
 * @returns The pictures, with the name of each
 */
export async function drawPictures() {
  await new Promise((resolve) => setTimeout(resolve, 300))
  await document.fonts.ready
  await Promise.all(document.getAnimations().map((animation) => animation.finished))
  const pictures = []
  for (const screen of document.querySelectorAll<HTMLElement>('[data-screen]')) {
    pictures.push({ name: screen.dataset.screen!, ...(await toSvg(screen.firstElementChild as HTMLElement)) })
  }
  return pictures
}
Object.assign(window, { drawPictures })

//#endregion
