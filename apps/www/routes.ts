import { index, route, type RouteConfig } from '@react-router/dev/routes'

/**
 * The addresses of the website.
 * - `/`: leads to the default language.
 * - `/:lang`: the home page in one language. Every page is inside it, so a new one is a line next to `home.tsx`.
 * - `/:lang/*`: every address that has no page.
 */
export default [
  index('routes/start.tsx'),
  route(':lang', 'routes/language.tsx', [
    index('routes/home.tsx'),
    route('*', 'routes/missing.tsx'),
  ]),
] satisfies RouteConfig
