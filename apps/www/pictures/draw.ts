import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import subsetFont from 'subset-font'
import { createServer } from 'vite'
import { LOCALES } from '../i18n'
import type { drawPictures } from './main'

//#region Settings

/**
 * The port of the page that shows the screens while they are drawn.
 */
const PORT = 3111

/**
 * Where the pictures go, from `apps/www`.
 */
const FOLDER = 'public/images/screens'

/**
 * Where the size of each picture goes. The page keeps its place with it while the picture loads.
 */
const SIZES = 'components/picture-sizes.json'

/**
 * The windows the screens are drawn in, by the end of the name of their files.
 */
const WINDOWS = { '': 1440, '-phone': 390 }

/**
 * Where Chrome and Edge usually are, on Windows, macOS and Linux.
 */
const BROWSERS = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
]

//#endregion

//#region Command

// `bun run pictures`: opens the screens in a hidden browser, and writes one SVG for each, in each language.

/**
 * Serves the page of the screens, with the styles of the website and nothing else of it.
 */
const server = await createServer({
  configFile: false,
  cacheDir: '../../node_modules/.vite/www-pictures',
  logLevel: 'warn',
  plugins: [tailwindcss()],
  resolve: { tsconfigPaths: true },
  server: { port: PORT, strictPort: true, hmr: false },
})
await server.listen()

/**
 * The hidden browser that draws them.
 */
const browser = await openBrowser()

/**
 * The width and the height of each picture, by the name of its file.
 */
const sizes: Record<string, [number, number]> = {}

/**
 * The SVG of each picture, by the name of its file.
 */
const files = new Map<string, string>()

try {
  for (const lang of LOCALES) {
    for (const [end, width] of Object.entries(WINDOWS)) {
      const pictures = await browser.draw(`http://localhost:${PORT}/pictures/index.html?lang=${lang}`, width)
      for (const { name, svg, fonts, ...size } of pictures) {
        const faces = await Promise.all(
          fonts.map(async ({ family, weight, range, url, text }) => {
            const file = await fetch(new URL(url, `http://localhost:${PORT}`))
            const font = await subsetFont(Buffer.from(await file.arrayBuffer()), text, { targetFormat: 'woff2' })
            return `@font-face{font-family:'${family}';font-weight:${weight};${range && `unicode-range:${range};`}src:url(data:font/woff2;base64,${font.toString('base64')})}`
          })
        )
        const file = `${lang}/${name}${end}`
        files.set(file, svg.replace('<!--fonts-->', () => `<style>${faces.join('')}</style>`))
        sizes[file] = [size.width, size.height]
      }
    }
  }
  // Only once all of them are drawn, so a failure leaves the old ones.
  await rm(FOLDER, { recursive: true, force: true })
  for (const lang of LOCALES) await mkdir(join(FOLDER, lang), { recursive: true })
  for (const [file, svg] of files) await writeFile(join(FOLDER, `${file}.svg`), svg)
  await writeFile(SIZES, `${JSON.stringify(sizes, null, 2).replace(/\[\s+(\d+),\s+(\d+)\s+\]/g, '[$1, $2]')}\n`)
  console.log(`${files.size} pictures drawn in ${FOLDER}`)
} finally {
  await browser.close()
  await server.close()
}
process.exit()

//#endregion

//#region Helpers

/**
 * Opens a hidden Chrome or Edge, with a profile of its own that is deleted at the end.
 *
 * @returns Two functions: `draw` opens a page and draws its screens, `close` closes the browser
 * @throws {Error} If neither browser is installed
 */
async function openBrowser() {
  const path = BROWSERS.find(existsSync)
  if (!path) throw new Error('The pictures are drawn with Chrome or Edge, and neither was found.')
  const profile = await mkdtemp(join(tmpdir(), 'bookie-pictures-'))
  const child = spawn(path, ['--headless=new', '--remote-debugging-port=0', '--no-first-run', '--hide-scrollbars', `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' })
  const port = (await until(() => readFile(join(profile, 'DevToolsActivePort'), 'utf8').catch(() => ''))).split('\n')[0]
  const pages = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()) as { type: string; webSocketDebuggerUrl: string }[]
  const socket = new WebSocket(pages.find(({ type }) => type === 'page')!.webSocketDebuggerUrl)
  await new Promise((resolve) => socket.addEventListener('open', resolve, { once: true }))

  let last = 0
  const send = (method: string, params = {}) =>
    new Promise<any>((resolve, reject) => {
      const id = ++last
      const listen = ({ data }: MessageEvent) => {
        const answer = JSON.parse(String(data))
        if (answer.id !== id) return
        socket.removeEventListener('message', listen)
        if (answer.error) reject(new Error(answer.error.message))
        else resolve(answer.result)
      }
      socket.addEventListener('message', listen)
      socket.send(JSON.stringify({ id, method, params }))
    })
  const run = async (expression: string) => {
    const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text)
    return result.value
  }

  return {
    draw: async (url: string, width: number): Promise<Awaited<ReturnType<typeof drawPictures>>> => {
      await send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false })
      await send('Page.navigate', { url })
      await until(() => run(`location.href === '${url}' && 'drawPictures' in window`).catch(() => false))
      return run('drawPictures()')
    },
    close: async () => {
      const closed = new Promise((resolve) => child.once('exit', resolve))
      await send('Browser.close').catch(() => child.kill())
      await closed
      // Windows can hold the files a little longer.
      await rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }).catch(() => {})
    },
  }
}

/**
 * Tries something until it gives a result.
 *
 * @param attempt - What to try
 * @returns Its result
 * @throws {Error} If there is none after 30 seconds
 */
async function until<Result>(attempt: () => Promise<Result>) {
  for (const end = Date.now() + 30_000; Date.now() < end; ) {
    const result = await attempt()
    if (result) return result
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  throw new Error('The browser took too long to answer.')
}

//#endregion
