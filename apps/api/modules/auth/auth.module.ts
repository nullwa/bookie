import { Module } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { JwtModule } from '@nestjs/jwt'
import { PassportModule } from '@nestjs/passport'

import { AuthJwtStrategy } from '@/common/strategies/auth-jwt.strategy'
import { GoogleStrategy } from '@/common/strategies/google.strategy'
import type { Env } from '@/config/env.config'
import { AuthController } from '@/modules/auth/auth.controller'
import { AuthService } from '@/modules/auth/auth.service'
import { AuthTasks } from '@/modules/auth/auth.task'
import { MailModule } from '@/modules/mail/mail.module'
import { UsersModule } from '@/modules/users/users.module'

/**
 * Registration, email verification, sign-in (with a password or Google), password change and reset,
 * sign-out and the signed-in user's profile, under `/auth`.
 * {@link JwtModule} signs the tokens: access tokens with its defaults (`AUTH_JWT_SECRET`,
 * `AUTH_ACCESS_TTL`), refresh tokens with their own secret and lifetime, email verification and password
 * reset tokens with their own lifetimes (see {@link AuthService}). Each token's `purpose` keeps it from passing for another,
 * and only HS256 signatures are accepted.
 * {@link AuthJwtStrategy} reads the access token on every request that isn't public, and
 * {@link GoogleStrategy} runs Google sign-in (OAuth 2.0 with `GOOGLE_CLIENT` and `GOOGLE_SECRET`).
 * {@link AuthTasks} reminds clients to verify their address.
 */
@Module({
  imports: [
    UsersModule,
    MailModule,
    PassportModule,
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        secret: config.get('AUTH_JWT_SECRET', { infer: true }),
        signOptions: { algorithm: 'HS256', expiresIn: config.get('AUTH_ACCESS_TTL', { infer: true }) },
        verifyOptions: { algorithms: ['HS256'] },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, AuthTasks, AuthJwtStrategy, GoogleStrategy],
})
export class AuthModule {}
