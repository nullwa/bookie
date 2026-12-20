import { SetMetadata, applyDecorators } from '@nestjs/common'
import type { ExecutionContext } from '@nestjs/common'
import type { Reflector } from '@nestjs/core'
import { ApiSecurity } from '@nestjs/swagger'

/**
 * Metadata key under which {@link Public} marks a route, read by {@link isPublic}.
 */
export const IS_PUBLIC_KEY = 'isPublic'

/**
 * Opens a route (or every route of a controller) to anyone.
 * `AuthJwtGuard` lets the request through without an access token, and `@Roles` / `@Abilities` don't
 * apply. Every other route requires one. The API docs show it as needing no token (an empty security
 * requirement).
 *
 * @example
 * @Public()
 * @Post('register')
 * register(@Body() dto: RegisterDto) {}
 */
export const Public = () => applyDecorators(SetMetadata(IS_PUBLIC_KEY, true), ApiSecurity({}))

/**
 * Whether the route, or its controller, is {@link Public | @Public()}.
 * Used by the guards to step aside.
 *
 * @param reflector Nest's reflector, to read the metadata.
 * @param context The current request.
 * @returns `true` for a public route.
 */
export function isPublic(reflector: Reflector, context: ExecutionContext): boolean {
  return reflector.getAllAndOverride<boolean | undefined>(IS_PUBLIC_KEY, [context.getHandler(), context.getClass()]) ?? false
}
