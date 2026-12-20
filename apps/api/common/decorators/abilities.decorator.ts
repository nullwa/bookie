import { SetMetadata } from '@nestjs/common'

import type { Ability } from '@bookie/kit'

/**
 * Metadata key under which {@link Abilities} stores its abilities, read by `AbilitiesGuard`.
 */
export const ABILITIES_KEY = 'abilities'

/**
 * Restricts a route (or every route of a controller) to users who hold every one of these abilities.
 * Others get `FORBIDDEN` (403) from `AbilitiesGuard`. On a method, it replaces the one on the controller.
 *
 * @param abilities The abilities a user needs, all of them.
 * @example
 * @Abilities('staff:view', 'staff:delete')
 * @Delete('staff/:id')
 * removeStaff() {}
 */
export const Abilities = (...abilities: Ability[]) => SetMetadata(ABILITIES_KEY, abilities)
