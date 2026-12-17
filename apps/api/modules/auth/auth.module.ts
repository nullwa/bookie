import { Module } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { JwtModule } from '@nestjs/jwt'
import { PassportModule } from '@nestjs/passport'

import { AuthJwtStrategy } from '@/common/strategies/auth-jwt.strategy'
import type { Env } from '@/config/env.config'
import { AuthController } from '@/modules/auth/auth.controller'
import { AuthService } from '@/modules/auth/auth.service'
import { UsersModule } from '@/modules/users/users.module'

@Module({
  imports: [
    UsersModule,
    PassportModule,
    // Signs the tokens: access tokens with these defaults, refresh tokens with their own secret and lifetime.
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        secret: config.get('AUTH_JWT_SECRET', { infer: true }),
        signOptions: { algorithm: 'HS256', expiresIn: config.get('AUTH_ACCESS_TTL', { infer: true }) },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, AuthJwtStrategy],
})
export class AuthModule {}
