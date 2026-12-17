import { Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { PassportStrategy } from '@nestjs/passport'
import { ExtractJwt, Strategy } from 'passport-jwt'

import type { Ability, UserRole } from '@bookie/kit'

import type { AuthUser } from '@/common/decorators/current-user.decorator'
import { ApiException } from '@/common/exceptions/api.exception'
import type { Env } from '@/config/env.config'

/** What a token carries. `purpose` keeps a refresh token from opening routes, even if leaked. */
export interface TokenPayload {
  sub: string
  role: UserRole
  abilities: Ability[]
  purpose: 'access' | 'refresh'
}

/**
 * Passport's 'jwt' strategy, run by the AuthJwtGuard on every route but @Public() ones: reads the
 * Bearer token from the Authorization header, checks its signature (HS256, AUTH_JWT_SECRET) and expiry,
 * then gives `request.user` from its content. No database read.
 */
@Injectable()
export class AuthJwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(config: ConfigService<Env, true>) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      secretOrKey: config.get('AUTH_JWT_SECRET', { infer: true }),
      algorithms: ['HS256'],
    })
  }

  validate({ sub, role, abilities, purpose }: TokenPayload): AuthUser {
    if (purpose !== 'access') throw new ApiException('UNAUTHORIZED')
    return { id: Number(sub), role, abilities }
  }
}
