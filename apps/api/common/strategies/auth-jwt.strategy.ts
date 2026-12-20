import { Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { PassportStrategy } from '@nestjs/passport'
import { ExtractJwt, Strategy } from 'passport-jwt'

import type { AccessTokenPayload, AuthUser } from '@bookie/kit'

import { ApiException } from '@/common/exceptions/api.exception'
import type { Env } from '@/config/env.config'

/**
 * Passport's `jwt` strategy, run by `AuthJwtGuard` on every route but `@Public()` ones.
 * Reads the Bearer token from the `Authorization` header, checks its signature (HS256,
 * `AUTH_JWT_SECRET`) and expiry, then gives `request.user` from its content. No database read.
 */
@Injectable()
export class AuthJwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(configService: ConfigService<Env, true>) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      secretOrKey: configService.get('AUTH_JWT_SECRET', { infer: true }),
      algorithms: ['HS256'],
    })
  }

  /**
   * Turns a verified token's payload into the signed-in user.
   *
   * @param payload The token's content, signature and expiry already checked.
   * @returns The user for `request.user`.
   * @throws ApiException `UNAUTHORIZED` (401) for a token that isn't an access token.
   */
  validate({ sub, role, abilities, purpose }: AccessTokenPayload): AuthUser {
    if (purpose !== 'access') throw new ApiException('UNAUTHORIZED')
    return { id: Number(sub), role, abilities }
  }
}
