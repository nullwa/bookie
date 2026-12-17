import { Module } from '@nestjs/common'
import type { MiddlewareConsumer, NestModule } from '@nestjs/common'
import { ConfigModule, ConfigService } from '@nestjs/config'
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR, APP_PIPE } from '@nestjs/core'
import { JwtModule } from '@nestjs/jwt'
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler'
import cookieParser from 'cookie-parser'

import { API_ERRORS } from '@bookie/kit'

import type { Env } from '@/config/env.config'
import { validateEnv } from '@/config/env.config'
import { DatabaseModule } from '@/database/database.module'
import { AuthModule } from '@/modules/auth/auth.module'
import { ApiExceptionFilter } from '@/common/filters/api-exception.filter'
import { AbilitiesGuard } from '@/common/guards/abilities.guard'
import { AuthGuard } from '@/common/guards/auth.guard'
import { RolesGuard } from '@/common/guards/roles.guard'
import { ResponseInterceptor } from '@/common/interceptors/response.interceptor'
import { ZodValidationPipe } from '@/common/pipes/zod-validation.pipe'

@Module({
  imports: [
    // Bun already loads the root .env (`--env-file` in package.json), so ConfigModule only validates it.
    ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true, validate: validateEnv }),
    DatabaseModule,
    AuthModule,
    // Default limit per client IP for every route: 100 requests a minute. Tighten sensitive routes
    // (login, refresh) with @Throttle(), skip one with @SkipThrottle(). Counters live in memory, so
    // they are per instance: move them to Redis if the API ever runs on several instances.
    ThrottlerModule.forRoot({
      throttlers: [{ ttl: 60_000, limit: 100 }],
      errorMessage: API_ERRORS.TOO_MANY_REQUESTS.message,
    }),
    // Signs and verifies the access tokens. Global: the AuthGuard (common/) and the auth module use it.
    // HS256 only, also when verifying, so a token can't pick its own algorithm.
    JwtModule.registerAsync({
      global: true,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        secret: config.get('AUTH_JWT_SECRET', { infer: true }),
        signOptions: { algorithm: 'HS256' },
        verifyOptions: { algorithms: ['HS256'] },
      }),
    }),
  ],
  providers: [
    // Registered here rather than in main.ts so they also apply in tests built from AppModule.
    // Guards run in this order: rate limit, then who the user is, then what they may do.
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_GUARD, useClass: AbilitiesGuard },
    { provide: APP_PIPE, useClass: ZodValidationPipe },
    { provide: APP_INTERCEPTOR, useClass: ResponseInterceptor },
    { provide: APP_FILTER, useClass: ApiExceptionFilter },
  ],
})
export class AppModule implements NestModule {
  // Fills `request.cookies`, read by the AuthGuard. Here rather than in main.ts, for the tests too.
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(cookieParser()).forRoutes('*')
  }
}
