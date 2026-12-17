import { SetMetadata } from '@nestjs/common'
import type { ExecutionContext } from '@nestjs/common'
import type { Reflector } from '@nestjs/core'

export const IS_PUBLIC_KEY = 'isPublic'

/**
 * Opens a route (or every route of a controller) to anyone: the AuthGuard lets the request through
 * without an access cookie, and @Roles / @Abilities don't apply. Every other route requires a session.
 *
 * @example
 * @Public()
 * @Post('register')
 * register(@Body() body: RegisterDto) {}
 */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true)

/** Whether the route, or its controller, is @Public(). Used by the guards to step aside. */
export function isPublic(reflector: Reflector, context: ExecutionContext): boolean {
  return reflector.getAllAndOverride<boolean | undefined>(IS_PUBLIC_KEY, [context.getHandler(), context.getClass()]) ?? false
}
