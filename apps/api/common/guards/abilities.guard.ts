import { Injectable } from '@nestjs/common'
import type { CanActivate, ExecutionContext } from '@nestjs/common'
import { Reflector } from '@nestjs/core'

import type { Ability, AuthRequest } from '@bookie/kit'

import { ABILITIES_KEY } from '@/common/decorators/abilities.decorator'
import { isPublic } from '@/common/decorators/public.decorator'
import { ApiException } from '@/common/exceptions/api.exception'

/**
 * Registered globally, after the RolesGuard: on a route with @Abilities(...), a user missing any of
 * them gets 403 FORBIDDEN. Routes without @Abilities, and @Public() ones, are left alone.
 */
@Injectable()
export class AbilitiesGuard implements CanActivate {
  constructor(private readonly _reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const abilities = this._reflector.getAllAndOverride<Ability[] | undefined>(ABILITIES_KEY, [
      context.getHandler(),
      context.getClass(),
    ])
    if (!abilities?.length || isPublic(this._reflector, context)) return true

    const { user } = context.switchToHttp().getRequest<AuthRequest>()
    if (!user) throw new ApiException('UNAUTHORIZED')
    if (!abilities.every((ability) => user.abilities.includes(ability))) throw new ApiException('FORBIDDEN')
    return true
  }
}
