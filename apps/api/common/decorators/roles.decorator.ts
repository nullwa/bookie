import { SetMetadata } from '@nestjs/common'

import type { UserRole } from '@bookie/kit'

/**
 * Metadata key under which {@link Roles} stores its roles, read by `RolesGuard`.
 */
export const ROLES_KEY = 'roles'

/**
 * Restricts a route (or every route of a controller) to users with one of these roles.
 * Others get `FORBIDDEN` (403) from `RolesGuard`. On a method, it replaces the one on the controller.
 *
 * @param roles The roles allowed, any one of them.
 * @example
 * @Roles('owner', 'manager')
 * @Get('staff')
 * listStaff() {}
 */
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles)
