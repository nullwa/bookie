import { resolve } from 'node:path'

import { ConfigService } from '@nestjs/config'
import type { NestExpressApplication } from '@nestjs/platform-express'

import type { Env } from '@/config/env.config'

/**
 * Where the uploaded pictures are served, after `API_URL`.
 */
export const UPLOADS_PATH = '/uploads'

/**
 * Serves the uploaded pictures (`API_UPLOADS_DIR`) at {@link UPLOADS_PATH}, for anyone.
 * Call it after helmet, so they get its headers too. A file never changes, so browsers keep it; the web app, on another
 * origin, may show it.
 *
 * @param app The Nest app, before it listens.
 */
export function setupUploads(app: NestExpressApplication): void {
  const config = app.get<ConfigService<Env, true>>(ConfigService)
  app.useStaticAssets(resolve(config.get('API_UPLOADS_DIR', { infer: true })), {
    prefix: config.get('API_PATH', { infer: true }) + UPLOADS_PATH,
    index: false,
    redirect: false,
    immutable: true,
    maxAge: '365d',
    setHeaders: (response) => void response.setHeader('Cross-Origin-Resource-Policy', 'cross-origin'),
  })
}
