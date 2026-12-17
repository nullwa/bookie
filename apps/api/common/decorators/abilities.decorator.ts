import { SetMetadata } from '@nestjs/common'

import type { Ability } from '@bookie/kit'

export const ABILITIES_KEY = 'abilities'

/**
 * Restricts a route (or every route of a controller) to users who hold every one of these abilities.
 * Others get 403 FORBIDDEN (AbilitiesGuard). On a method, it replaces the one on the controller.
 *
 * @example
 * @Abilities('staff:view', 'staff:delete')
 * @Delete('staff/:id')
 * removeStaff() {}
 */
export const Abilities = (...abilities: Ability[]) => SetMetadata(ABILITIES_KEY, abilities)
