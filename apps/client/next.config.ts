import type { NextConfig } from 'next'

/**
 * The settings of the web app.
 * - `cacheComponents`: pages are dynamic unless a part is cached with `use cache`.
 * - `partialPrefetching`: links prefetch only the static parts of a page.
 * - `reactCompiler`: components are memoized at build time.
 * - `turbopack.rules`: Tailwind CSS processes the `.css` files.
 *
 * `@bookie/kit` needs no setting: Turbopack compiles workspace packages by itself.
 */
const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  reactCompiler: true,
  turbopack: {
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
}

export default nextConfig
