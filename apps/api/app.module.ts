import { Module } from '@nestjs/common'
import { ConditionalModule, ConfigModule } from '@nestjs/config'
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR, APP_PIPE } from '@nestjs/core'
import { ScheduleModule } from '@nestjs/schedule'
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler'

import { API_ERRORS } from '@bookie/kit'

import { ApiExceptionFilter } from '@/common/filters/api-exception.filter'
import { AbilitiesGuard } from '@/common/guards/abilities.guard'
import { AuthJwtGuard } from '@/common/guards/auth-jwt.guard'
import { RolesGuard } from '@/common/guards/roles.guard'
import { ResponseInterceptor } from '@/common/interceptors/response.interceptor'
import { ZodValidationPipe } from '@/common/pipes/zod-validation.pipe'
import { validateEnv } from '@/config/env.config'
import { DatabaseModule } from '@/database/database.module'
import { AuthModule } from '@/modules/auth/auth.module'
import { AvailabilityModule } from '@/modules/availability/availability.module'
import { BookingsModule } from '@/modules/bookings/bookings.module'
import { BusinessesModule } from '@/modules/businesses/businesses.module'
import { DevModule } from '@/modules/dev/dev.module'
import { ServicesModule } from '@/modules/services/services.module'
import { StaffModule } from '@/modules/staff/staff.module'
import { ResourcesModule } from '@/modules/resources/resources.module'
import { UsersModule } from '@/modules/users/users.module'

/**
 * The root module: config, database, feature modules, and what applies to every route.
 * Guards, the validation pipe, the response interceptor and the exception filter are registered here
 * rather than in `main.ts`, so they also apply in tests built from {@link AppModule}.
 */
@Module({
  imports: [
    // Bun already loads the root .env (`--env-file` in package.json), so ConfigModule only validates it.
    ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true, validate: validateEnv }),
    DatabaseModule,
    // Runs the @Cron() tasks, e.g. deleting expired refresh tokens (UsersTasks).
    ScheduleModule.forRoot(),
    AuthModule,
    UsersModule,
    BusinessesModule,
    StaffModule,
    ServicesModule,
    ResourcesModule,
    AvailabilityModule,
    BookingsModule,
    // Development tools (POST /dev/seed): never loaded in production.
    ConditionalModule.registerWhen(DevModule, (env) => env.APP_ENV !== 'production'),
    // Default limit per client IP for every route: 100 requests a minute. Tighten sensitive routes
    // (login, emails) with @StrictThrottle(), skip one with @SkipThrottle(). Counters live in memory, so
    // they are per instance: move them to Redis if the API ever runs on several instances.
    ThrottlerModule.forRoot({
      throttlers: [{ ttl: 60_000, limit: 100 }],
      errorMessage: API_ERRORS.TOO_MANY_REQUESTS.message,
    }),
  ],
  providers: [
    // Guards run in this order: rate limit, then who the user is, then what they may do.
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: AuthJwtGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_GUARD, useClass: AbilitiesGuard },
    { provide: APP_PIPE, useClass: ZodValidationPipe },
    { provide: APP_INTERCEPTOR, useClass: ResponseInterceptor },
    { provide: APP_FILTER, useClass: ApiExceptionFilter },
  ],
})
export class AppModule {}
