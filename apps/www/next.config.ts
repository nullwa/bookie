import type { NextConfig } from 'next'
import { LOCALES } from '@/i18n'

/**
 * The settings of Next.js.
 * - `env`: fixes `APP_ENV` during the build, for the icon of the environment. `next start` would read the one of `.env` otherwise.
 * - `redirects`: `/` leads to the default language. The redirection is temporary, so the default can change.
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
  experimental: { agentUpgrade: false },
  turbopack: {
    rules: {
      '*.css': { loaders: ['@tailwindcss/turbopack'], as: '*.css' },
    },
  },
}

export default nextConfig
