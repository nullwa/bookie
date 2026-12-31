import { index, route, type RouteConfig } from '@react-router/dev/routes'

/**
 * The addresses of the website. `:lang` is a language, such as `/fr`, and `*` is anything after it that has no page.
 */
export default [index('routes/start.tsx'), route(':lang', 'routes/home.tsx'), route(':lang/*', 'routes/missing.tsx')] satisfies RouteConfig
