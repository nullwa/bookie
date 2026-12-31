import type { Config } from '@react-router/dev/config'
import { LOCALES } from './i18n'

/**
 * The settings of React Router.
 * - `appDirectory`: `root.tsx` and `routes.ts` are in this folder, instead of the usual `app/`.
 * - `ssr`: there is no server. The build writes files that any host can serve.
 * - `prerender`: the pages written ahead as HTML, one per language.
 *
 * The build also writes `index.html`, for `/` and for the addresses that don't exist: the host has to serve it for both.
 */
export default {
  appDirectory: '.',
  ssr: false,
  prerender: LOCALES.map((lang) => `/${lang}`),
} satisfies Config
