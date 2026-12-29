import { Injectable } from '@nestjs/common'
import type { ExecutionContext } from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import { AuthGuard } from '@nestjs/passport'
import type { Request } from 'express'

import { IS_AUTH_OPTIONAL_KEY } from '@/common/decorators/optional-auth.decorator'
import { isPublic } from '@/common/decorators/public.decorator'
import { ApiException } from '@/common/exceptions/api.exception'

/**
 * Registered globally, after `ThrottlerGuard`: every route requires an access token, except `@Public()` ones.
 * An `@OptionalAuth()` route takes a request without a token, but checks the one it gets. Passport's `jwt` strategy (`AuthJwtStrategy`) checks it and sets `request.user`.
 * - No token, bad signature, refresh token: `UNAUTHORIZED` (401).
 * - Expired: `TOKEN_EXPIRED` (401), so the web app knows to refresh it.
 * - Session ended or user deleted: `UNAUTHORIZED` (401); account deactivated: `ACCOUNT_DEACTIVATED` (403).
 */
@Injectable()
export class AuthJwtGuard extends AuthGuard('jwt') {
  constructor(private readonly _reflector: Reflector) {
    super()
  }

  /**
   * Skips the token check on `@Public()` routes, and on `@OptionalAuth()` ones without a token; elsewhere runs Passport's `jwt` strategy.
   *
   * @param context The current request.
   * @returns `true` when the request may go on.
   */
  override canActivate(context: ExecutionContext) {
    const isChecked = this._reflector.getAllAndOverride<boolean | undefined>(IS_AUTH_OPTIONAL_KEY, [context.getHandler(), context.getClass()]) && context.switchToHttp().getRequest<Request>().headers.authorization !== undefined
    return (!isChecked && isPublic(this._reflector, context)) || super.canActivate(context)
  }

  /**
   * Turns Passport's outcome into the signed-in user, or an API error.
   *
   * @param error An error thrown while checking the token.
   * @param user The user the strategy gave, or `false`.
   * @param info Why there is no user, e.g. a `TokenExpiredError`.
   * @returns The signed-in user.
   * @throws ApiException `TOKEN_EXPIRED` (401) for an expired token.
   * @throws ApiException `UNAUTHORIZED` (401) for a missing or invalid one.
   */
  override handleRequest<TUser>(error: unknown, user: TUser | false, info: unknown): TUser {
    if (error) throw error
    if (user) return user
    throw new ApiException(info instanceof Error && info.name === 'TokenExpiredError' ? 'TOKEN_EXPIRED' : 'UNAUTHORIZED')
  }
}
