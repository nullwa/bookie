import { Injectable } from '@nestjs/common'
import type { CanActivate, ExecutionContext } from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import { JwtService, TokenExpiredError } from '@nestjs/jwt'
import type { Request } from 'express'
import { z } from 'zod'

import { ABILITIES, USER_ROLES } from '@bookie/kit'

import type { AuthRequest } from '@/common/decorators/current-user.decorator'
import { isPublic } from '@/common/decorators/public.decorator'
import { ApiException } from '@/common/exceptions/api.exception'

/** Name of the cookie that carries the access token (HttpOnly: the web app never reads it). */
export const ACCESS_TOKEN_COOKIE = 'bookie_access'

/**
 * What an access token carries: the user id in `sub` (a string, as JWT wants), their role and
 * abilities. Checked even though the API signed it, so a token from an older shape is refused.
 */
export const accessTokenSchema = z.object({
  sub: z.string().regex(/^\d+$/),
  role: z.enum(USER_ROLES),
  abilities: z.array(z.enum(ABILITIES)),
})

export type AccessTokenPayload = z.infer<typeof accessTokenSchema>

/**
 * Registered globally, after the ThrottlerGuard: every route requires a session, except @Public() ones.
 * Reads the access token from its cookie, checks its signature and expiry, then sets `request.user`
 * (see @CurrentUser). No database read: role and abilities come from the token.
 * - no cookie, bad signature or unexpected content: 401 UNAUTHORIZED
 * - expired: 401 SESSION_EXPIRED, so the web app knows to renew the session
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (isPublic(this.reflector, context)) return true

    const request = context.switchToHttp().getRequest<Request & AuthRequest>()
    const token: unknown = request.cookies?.[ACCESS_TOKEN_COOKIE]
    if (typeof token !== 'string' || !token) throw new ApiException('UNAUTHORIZED')

    let decoded: unknown
    try {
      decoded = await this.jwt.verifyAsync(token)
    } catch (error) {
      throw new ApiException(error instanceof TokenExpiredError ? 'SESSION_EXPIRED' : 'UNAUTHORIZED')
    }

    const payload = accessTokenSchema.safeParse(decoded)
    if (!payload.success) throw new ApiException('UNAUTHORIZED')

    const { sub, role, abilities } = payload.data
    request.user = { id: Number(sub), role, abilities }
    return true
  }
}
