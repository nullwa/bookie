import { SetMetadata } from '@nestjs/common'

import type { UserRole } from '@bookie/kit'

export const ROLES_KEY = 'roles'

/**
 * Restricts a route (or every route of a controller) to users with one of these roles. Others get
 * 403 FORBIDDEN (RolesGuard). On a method, it replaces the one on the controller.
 *
 * @example
 * @Roles('owner', 'manager')
 * @Get('staff')
 * listStaff() {}
 */
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles)
