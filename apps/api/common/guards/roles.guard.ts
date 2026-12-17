import { Injectable } from '@nestjs/common'
import type { CanActivate, ExecutionContext } from '@nestjs/common'
import { Reflector } from '@nestjs/core'

import type { UserRole } from '@bookie/kit'

import type { AuthRequest } from '@/common/decorators/current-user.decorator'
import { isPublic } from '@/common/decorators/public.decorator'
import { ROLES_KEY } from '@/common/decorators/roles.decorator'
import { ApiException } from '@/common/exceptions/api.exception'

/**
 * Registered globally, after the AuthJwtGuard: on a route with @Roles(...), a user whose role isn't
 * listed gets 403 FORBIDDEN. Routes without @Roles, and @Public() ones, are left alone.
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndOverride<UserRole[] | undefined>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ])
    if (!roles?.length || isPublic(this.reflector, context)) return true

    const { user } = context.switchToHttp().getRequest<AuthRequest>()
    if (!user) throw new ApiException('UNAUTHORIZED')
    if (!roles.includes(user.role)) throw new ApiException('FORBIDDEN')
    return true
  }
}
