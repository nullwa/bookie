import { createParamDecorator } from '@nestjs/common'
import type { ExecutionContext } from '@nestjs/common'

import type { AuthRequest } from '@bookie/kit'

/**
 * The signed-in user (AuthUser in @bookie/kit), set by the AuthJwtGuard. Use it on routes that aren't @Public(): on those, it's undefined.
 *
 * @example
 * @Get('me')
 * profile(@CurrentUser() user: AuthUser) {}
 */
export const CurrentUser = createParamDecorator((_data: unknown, context: ExecutionContext) => {
  return context.switchToHttp().getRequest<AuthRequest>().user
})
