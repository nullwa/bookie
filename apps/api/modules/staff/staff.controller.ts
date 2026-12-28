import { Controller, Get } from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'

import { workplaceSchema } from '@bookie/kit'
import type { AuthUser, Workplace } from '@bookie/kit'

import { ApiDoc } from '@/common/decorators/api-doc.decorator'
import { CurrentUser } from '@/common/decorators/current-user.decorator'
import { Roles } from '@/common/decorators/roles.decorator'
import { StaffService } from '@/modules/staff/staff.service'

/**
 * Routes under `/staff`, for the people who work for a business.
 * Managing a business's staff is under `/businesses/:id/staff` (`BusinessStaffController`). The work is
 * done by {@link StaffService}.
 */
@ApiTags('Staff')
@Controller('staff')
export class StaffController {
  constructor(private readonly _staffService: StaffService) {}

  //#region Own workplace

  /**
   * `GET /staff/me`: where the signed-in user works.
   *
   * @param me The signed-in manager or staff member.
   * @returns Their place there, and the business.
   * @throws ApiException `FORBIDDEN` (403) for any other role.
   * @throws ApiException `NOT_FOUND` (404) if they don't work for a business.
   */
  @ApiDoc({
    summary: 'My workplace',
    description: 'The business the signed-in manager or staff member works for, and their place in it.',
    response: workplaceSchema,
    errors: ['FORBIDDEN', 'NOT_FOUND'],
  })
  @Roles('manager', 'staff')
  @Get('me')
  findMine(@CurrentUser() me: AuthUser): Promise<Workplace> {
    return this._staffService.findWorkplace(me.id)
  }

  //#endregion
}
