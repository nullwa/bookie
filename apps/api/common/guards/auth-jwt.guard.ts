import { Injectable } from '@nestjs/common'
import type { ExecutionContext } from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import { AuthGuard } from '@nestjs/passport'

import { isPublic } from '@/common/decorators/public.decorator'
import { ApiException } from '@/common/exceptions/api.exception'

/**
 * Registered globally, after the ThrottlerGuard: every route requires an access token, except
 * @Public() ones. Passport's 'jwt' strategy (AuthJwtStrategy) checks it and sets `request.user`.
 * - no token, bad signature, refresh token: 401 UNAUTHORIZED
 * - expired: 401 TOKEN_EXPIRED, so the web app knows to refresh it
 */
@Injectable()
export class AuthJwtGuard extends AuthGuard('jwt') {
  constructor(private readonly _reflector: Reflector) {
    super()
  }

  override canActivate(context: ExecutionContext) {
    return isPublic(this._reflector, context) || super.canActivate(context)
  }

  override handleRequest<TUser>(error: unknown, user: TUser | false, info: unknown): TUser {
    if (error) throw error
    if (user) return user
    throw new ApiException(info instanceof Error && info.name === 'TokenExpiredError' ? 'TOKEN_EXPIRED' : 'UNAUTHORIZED')
  }
}
