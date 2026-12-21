import { Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { PassportStrategy } from '@nestjs/passport'
import { ExtractJwt, Strategy } from 'passport-jwt'

import type { AccessTokenPayload, AuthUser } from '@bookie/kit'

import { ApiException } from '@/common/exceptions/api.exception'
import type { Env } from '@/config/env.config'
import { UsersService } from '@/modules/users/users.service'

/**
 * Passport's `jwt` strategy, run by `AuthJwtGuard` on every route but `@Public()` ones.
 * Reads the Bearer token from the `Authorization` header and checks its signature (HS256,
 * `AUTH_JWT_SECRET`) and expiry. Then reads the user and their session, so a deactivation, a revoked
 * session (sign-out) or a change of rights applies at once, not when the token expires.
 */
@Injectable()
export class AuthJwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  /**
   * Configures the strategy from the environment.
   *
   * @param configService The validated environment.
   * @param _usersService Reads the user and their session on each request.
   */
  constructor(
    configService: ConfigService<Env, true>,
    private readonly _usersService: UsersService
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      secretOrKey: configService.get('AUTH_JWT_SECRET', { infer: true }),
      algorithms: ['HS256'],
    })
  }

  /**
   * Turns a verified token's payload into the signed-in user, as the database has them now.
   *
   * @param payload The token's content, signature and expiry already checked.
   * @returns The user for `request.user`, with the role and abilities they have now.
   * @throws ApiException `UNAUTHORIZED` (401) for a token that isn't an access token, whose user was
   * deleted, or whose session was ended (signed out, or a password change elsewhere).
   * @throws ApiException `ACCOUNT_DEACTIVATED` (403) for a deactivated account.
   */
  async validate({ sub, sid, purpose }: AccessTokenPayload): Promise<AuthUser> {
    if (purpose !== 'access' || typeof sid !== 'number') throw new ApiException('UNAUTHORIZED')
    const found = await this._usersService.findSignedIn(Number(sub), sid)
    if (!found) throw new ApiException('UNAUTHORIZED')
    if (!found.user.isActive) throw new ApiException('ACCOUNT_DEACTIVATED')
    if (!found.signedIn) throw new ApiException('UNAUTHORIZED')

    const { id, role, abilities } = found.user
    return { id, sessionId: sid, role, abilities }
  }
}
