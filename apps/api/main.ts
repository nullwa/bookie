import { NestFactory } from '@nestjs/core'
import { ValidationPipe } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'

import type { Env } from '@/config/env.config'
import { AppModule } from '@/app.module'

async function bootstrap() {
  const app = await NestFactory.create(AppModule)
  const config = app.get<ConfigService<Env, true>>(ConfigService)

  // Run onModuleDestroy hooks (e.g. close the database pool) on Ctrl+C / SIGTERM.
  app.enableShutdownHooks()

  /**
   * Strip unknown properties and reject requests undeclared fields.
   * this prevents mass-assignment attackes where a caller sends extra fields.
   */
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    })
  )

  /**
   * Restricts CORS to your frontend origin in production.
   * API_CORS should be set per environment (see the root .env).
   */
  const port = config.get('API_PORT', { infer: true })
  const cors = config.get('API_CORS', { infer: true })
  app.enableCors({
    origin: cors,
    credentials: true,
  })

  await app.listen(port)

  console.log('Application is running on port', port)
  console.log('CORS origin is', cors)
}

bootstrap().catch((err) => {
  console.error('Error starting the application:', err)
  process.exit(1)
})
