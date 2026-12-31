import { existsSync } from 'node:fs'
import { reactRouter } from '@react-router/dev/vite'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, type Plugin } from 'vite'

//#region Settings

/**
 * The settings of Vite, which serves the website in development and builds it.
 * - `cacheDir`: outside this folder. React Router watches all of it, and would reload its settings for each file of the cache.
 * - `envDir`: the `.env` file is at the repository root. Only `VITE_*` variables reach the browser.
 * - `tsconfigPaths`: `@/` is read from `tsconfig.json`.
 * - `server`: the API only accepts the website from port `3000`, so another one is an error.
 */
export default defineConfig({
  plugins: [tailwindcss(), reactRouter(), previewPages()],
  cacheDir: '../../node_modules/.vite/www',
  envDir: '../..',
  resolve: { tsconfigPaths: true },
  server: { port: 3000, strictPort: true },
  preview: { port: 3000, strictPort: true },
})

//#endregion

//#region Helpers

/**
 * Makes `vite preview` answer `/fr` with `fr/index.html`, as a host does. It only looks there for `/fr/`.
 *
 * @returns The plugin
 */
function previewPages(): Plugin {
  return {
    name: 'preview-pages',
    configurePreviewServer({ middlewares }) {
      middlewares.use((request, _response, next) => {
        const page = /^\/\w+$/.exec(request.url ?? '')?.[0]
        if (page && existsSync(`build/client${page}/index.html`)) request.url = `${page}/index.html`
        next()
      })
    },
  }
}

//#endregion
