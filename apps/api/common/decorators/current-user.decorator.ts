import { createParamDecorator } from '@nestjs/common'
import type { ExecutionContext } from '@nestjs/common'

import type { AuthRequest } from '@bookie/kit'

/**
 * The signed-in user (`AuthUser`), as `AuthJwtGuard` read it from the access token.
 * Use it only on routes that aren't `@Public()`: on those, it's `undefined`. On an
 * `@OptionalAuth()` one, it's `undefined` for a visitor.
 *
 * @example
 * @Get('me')
 * profile(@CurrentUser() user: AuthUser) {}
 */
export const CurrentUser = createParamDecorator((_data: unknown, context: ExecutionContext) => {
  return context.switchToHttp().getRequest<AuthRequest>().user
})
