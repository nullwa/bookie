import { Injectable } from '@nestjs/common'
import type { CanActivate, ExecutionContext } from '@nestjs/common'
import { Reflector } from '@nestjs/core'

import type { AuthRequest, UserRole } from '@bookie/kit'

import { isPublic } from '@/common/decorators/public.decorator'
import { ROLES_KEY } from '@/common/decorators/roles.decorator'
import { ApiException } from '@/common/exceptions/api.exception'

/**
 * Registered globally, after `AuthJwtGuard`: checks the roles `@Roles()` asks for.
 * A user whose role isn't listed gets `FORBIDDEN` (403). Routes without `@Roles()`, and `@Public()`
 * ones, are left alone.
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly _reflector: Reflector) {}

  /**
   * Lets the request through if the route lists no roles, or the user has one of them.
   *
   * @param context The current request.
   * @returns `true` when the request may go on.
   * @throws ApiException `UNAUTHORIZED` (401) if no user is signed in.
   * @throws ApiException `FORBIDDEN` (403) otherwise.
   */
  canActivate(context: ExecutionContext): boolean {
    const roles = this._reflector.getAllAndOverride<UserRole[] | undefined>(ROLES_KEY, [context.getHandler(), context.getClass()])
    if (!roles?.length || isPublic(this._reflector, context)) return true

    const { user } = context.switchToHttp().getRequest<AuthRequest>()
    if (!user) throw new ApiException('UNAUTHORIZED')
    if (!roles.includes(user.role)) throw new ApiException('FORBIDDEN')
    return true
  }
}
