import { ThemeProvider } from '@bookie/ui/theme'
import { Outlet } from 'react-router'
import { Problem } from '@/components/problem'
import { FORMATS, isLocale } from '@/i18n'
import { I18nProvider } from '@/providers/i18n-provider'
import type { Route } from './+types/language'

/**
 * What every page of a language shares: its texts, and the locale of the `@bookie/ui` components.
 *
 * @param props - What React Router knows of the page
 * @param props.params - The `lang` part of the address. An unknown language is a page that doesn't exist
 * @returns The page of the address, inside the providers
 */
export default function Language({ params: { lang } }: Route.ComponentProps) {
  if (!isLocale(lang)) return <Problem missing />

  return (
    <ThemeProvider size='normal' radius='soft' locale={FORMATS[lang]}>
      <I18nProvider lang={lang}>
        <Outlet />
      </I18nProvider>
    </ThemeProvider>
  )
}
