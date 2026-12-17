import { createParamDecorator } from '@nestjs/common'
import type { ExecutionContext } from '@nestjs/common'

import type { Ability, UserRole } from '@bookie/kit'

/**
 * The signed-in user, as the AuthJwtStrategy reads it from the access token: no database read.
 * Role and abilities are those of when the token was issued.
 */
export interface AuthUser {
  id: number
  role: UserRole
  abilities: Ability[]
}

/** A request that went through the AuthJwtGuard: `user` is set on every route but @Public() ones. */
export interface AuthRequest {
  user?: AuthUser
}

/**
 * The signed-in user (see AuthUser). Use it on routes that aren't @Public(): on those, it's undefined.
 *
 * @example
 * @Get('me')
 * profile(@CurrentUser() user: AuthUser) {}
 */
export const CurrentUser = createParamDecorator((_data: unknown, context: ExecutionContext) => {
  return context.switchToHttp().getRequest<AuthRequest>().user
})
