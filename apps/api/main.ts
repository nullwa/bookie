import { Logger } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { ConfigService } from '@nestjs/config'
import type { NestExpressApplication } from '@nestjs/platform-express'
import helmet from 'helmet'

import { AppModule } from '@/app.module'
import { setupDocs } from '@/config/docs.config'
import type { Env } from '@/config/env.config'
import { setupUploads } from '@/config/uploads.config'

/**
 * Logs startup, and its failure.
 */
const logger = new Logger('Bootstrap')

/**
 * Starts the API: the path its routes start with, shutdown hooks, proxies, the docs outside production, security headers, the uploaded
 * pictures, CORS,
 * then listens on `API_PORT`.
 */
async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule)
  const config = app.get<ConfigService<Env, true>>(ConfigService)

  // Behind a shared domain, every route is under the path of API_URL, such as /api.
  const path = config.get('API_PATH', { infer: true })
  if (path) app.setGlobalPrefix(path)

  // Run onModuleDestroy hooks (e.g. close the database pool) on Ctrl+C / SIGTERM.
  app.enableShutdownHooks()

  // Behind proxies, take the client's IP from X-Forwarded-For (see API_TRUST_PROXY in env.config.ts).
  app.set('trust proxy', config.get('API_TRUST_PROXY', { infer: true }))

  // API docs at /docs (Scalar), outside production. Before helmet, whose CSP would block Scalar's CDN script.
  const docs = config.get('APP_ENV', { infer: true }) !== 'production'
  if (docs) setupDocs(app)

  // Security headers (HSTS, no MIME sniffing, no framing, ...) and no `X-Powered-By: Express`.
  // Validation, error format and rate limiting are registered in AppModule.
  app.use(helmet())

  // The uploaded pictures, at /uploads. After helmet, so they get its headers too.
  setupUploads(app)

  // Only the web app's origin (API_CORS, set per environment in the root .env) may call the API from a browser.
  const port = config.get('API_PORT', { infer: true })
  const cors = config.get('API_CORS', { infer: true })
  app.enableCors({ origin: cors, credentials: true })

  await app.listen(port)

  logger.log(`Application is running on port ${port}`)
  logger.log(`CORS origin is ${cors}`)
  if (docs) logger.log(`API docs at http://localhost:${port}${path}/docs`)
}

bootstrap().catch((err) => {
  logger.error('Error starting the application', err instanceof Error ? err.stack : err)
  process.exit(1)
})
