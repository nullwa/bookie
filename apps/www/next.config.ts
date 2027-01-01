import type { NextConfig } from 'next'
import { LOCALES } from '@/i18n'

/**
 * The settings of Next.js.
 * - `env`: gives `APP_ENV` to the components in the browser too, for the logo of the environment.
 * - `redirects`: `/` leads to the default language. The redirection is temporary, so the default can change.
 * - `experimental.globalNotFound`: `app/global-not-found.tsx` answers the addresses that start with no language of the website.
 * - `agentRules` and `experimental.agentUpgrade`: off, so that `next dev` doesn't write an `AGENTS.md` file in the project.
 * - `turbopack.rules`: Tailwind CSS processes the `.css` files.
 *
 * `@bookie/ui` needs no setting: Turbopack compiles workspace packages by itself.
 */
const nextConfig: NextConfig = {
  poweredByHeader: false,
  env: { APP_ENV: process.env.APP_ENV },
  redirects: () => [{ source: '/', destination: `/${LOCALES[0]}`, permanent: false }],
  agentRules: false,
  experimental: { globalNotFound: true, agentUpgrade: false },
  turbopack: {
    rules: {
      '*.css': { loaders: ['@tailwindcss/turbopack'], as: '*.css' },
    },
  },
}

export default nextConfig
