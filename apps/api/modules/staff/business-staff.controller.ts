import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post } from '@nestjs/common'
import { ApiParam, ApiTags } from '@nestjs/swagger'

import { CreateStaffDto, IdParamsDto, ResetStaffPasswordDto, StaffParamsDto, UpdateStaffDto, staffSchema } from '@bookie/kit'
import type { AuthUser, Staff } from '@bookie/kit'

import { Abilities } from '@/common/decorators/abilities.decorator'
import { ApiDoc } from '@/common/decorators/api-doc.decorator'
import { CurrentUser } from '@/common/decorators/current-user.decorator'
import { Roles } from '@/common/decorators/roles.decorator'
import { StrictThrottle } from '@/common/decorators/strict-throttle.decorator'
import { StaffService } from '@/modules/staff/staff.service'

/**
 * Routes under `/businesses/:id/staff`, for the owner and the staff of that business.
 * Each needs a `staff:*` ability; a business the user isn't part of answers `NOT_FOUND`, as if it didn't
 * exist. The work is done by {@link StaffService}.
 */
@ApiTags('Staff')
@ApiParam({ name: 'id', type: 'integer', description: "The business's id." })
@Abilities('staff:view')
@Controller('businesses/:id/staff')
export class BusinessStaffController {
  constructor(private readonly _staffService: StaffService) {}

  //#region Staff

  /**
   * `POST /businesses/:id/staff`: creates the account of someone who works for a business.
   * Limited to 5 accounts a minute per IP address.
   *
   * @param params The id of the business.
   * @param me The signed-in user.
   * @param dto The new account.
   * @returns The person, with the address they sign in with.
   * @throws ApiException `FORBIDDEN` (403) without the `staff:mod` ability, or for anyone but the owner
   * creating a manager.
   * @throws ApiException `NOT_FOUND` (404) if the user isn't part of such a business.
   * @throws QueryFailedError when the username is taken in this business, answered as `EMAIL_ALREADY_USED` (409).
   */
  @ApiDoc({
    summary: 'Create a staff account',
    description:
      'Creates the account of someone who works for the business, as staff (the default) or as a manager, with a first password to give them; they can change it once signed in. They sign in at once with the email in the answer, <username>@<business slug>.bookie: no inbox exists there, so nothing is ever sent to it. A username already taken in this business gets EMAIL_ALREADY_USED. Needs the staff:mod ability: the owner and managers have it, but only the owner creates managers. Limited to 5 accounts a minute per IP address.',
    status: HttpStatus.CREATED,
    response: staffSchema,
    errors: ['FORBIDDEN', 'NOT_FOUND', 'EMAIL_ALREADY_USED'],
  })
  @Abilities('staff:mod')
  @StrictThrottle()
  @Post()
  create(@Param() { id }: IdParamsDto, @CurrentUser() me: AuthUser, @Body() dto: CreateStaffDto): Promise<Staff> {
    return this._staffService.create(me, id, dto)
  }

  /**
   * `GET /businesses/:id/staff`: the people who work for a business.
   *
   * @param params The id of the business.
   * @param me The signed-in user.
   * @returns The staff, in the order they were added.
   * @throws ApiException `FORBIDDEN` (403) without the `staff:view` ability.
   * @throws ApiException `NOT_FOUND` (404) if the user isn't part of such a business.
   */
  @ApiDoc({
    summary: 'List the staff',
    description: 'Everyone who works for a business, in the order they were added: its owner first, then managers and staff. For the people of that business. Their id is what services name in staffIds.',
    response: staffSchema.array(),
    errors: ['FORBIDDEN', 'NOT_FOUND'],
  })
  @Get()
  list(@Param() { id }: IdParamsDto, @CurrentUser() me: AuthUser): Promise<Staff[]> {
    return this._staffService.list(me, id)
  }

  /**
   * `PATCH /businesses/:id/staff/:staffId`: makes someone a manager, or a plain staff member.
   *
   * @param params The ids of the business and of the person's place in it.
   * @param me The signed-in owner.
   * @param dto The new role.
   * @returns The person, with the new role.
   * @throws ApiException `FORBIDDEN` (403) for anyone but an owner.
   * @throws ApiException `NOT_FOUND` (404) if the owner has no such business or staff member.
   */
  @ApiDoc({
    summary: 'Change a role',
    description: 'Makes someone who works for the business a manager, or a plain staff member. Their rights change at once. Owners only.',
    response: staffSchema,
    errors: ['FORBIDDEN', 'NOT_FOUND'],
  })
  @ApiParam({ name: 'staffId', type: 'integer', description: "The person's id in the staff list (id, not userId)." })
  @Roles('owner')
  @Patch(':staffId')
  updateRole(@Param() { id, staffId }: StaffParamsDto, @CurrentUser() me: AuthUser, @Body() dto: UpdateStaffDto): Promise<Staff> {
    return this._staffService.setRole(me, id, staffId, dto.role)
  }

  /**
   * `POST /businesses/:id/staff/:staffId/reset-password`: gives someone a new password.
   *
   * @param params The ids of the business and of the person's place in it.
   * @param me The signed-in user.
   * @param dto The new password.
   * @returns The person.
   * @throws ApiException `FORBIDDEN` (403) without the `staff:mod` ability, or for anyone but the owner on
   * a manager's account.
   * @throws ApiException `NOT_FOUND` (404) if the user isn't part of such a business, or it has no such staff member.
   */
  @ApiDoc({
    summary: "Reset someone's password",
    description: "Gives someone who works for the business a new password, e.g. when they forgot theirs: staff accounts have no inbox for a reset link. They are signed out everywhere. Needs the staff:mod ability; only the owner resets a manager's. Limited to 5 requests a minute per IP address.",
    response: staffSchema,
    errors: ['FORBIDDEN', 'NOT_FOUND'],
  })
  @ApiParam({ name: 'staffId', type: 'integer', description: "The person's id in the staff list (id, not userId)." })
  @Abilities('staff:mod')
  @StrictThrottle()
  @HttpCode(HttpStatus.OK)
  @Post(':staffId/reset-password')
  resetPassword(@Param() { id, staffId }: StaffParamsDto, @CurrentUser() me: AuthUser, @Body() dto: ResetStaffPasswordDto): Promise<Staff> {
    return this._staffService.resetPassword(me, id, staffId, dto.password)
  }

  /**
   * `POST /businesses/:id/staff/:staffId/deactivate`: deactivates someone's account.
   *
   * @param params The ids of the business and of the person's place in it.
   * @param me The signed-in owner.
   * @returns The person, deactivated.
   * @throws ApiException `FORBIDDEN` (403) for anyone but an owner.
   * @throws ApiException `NOT_FOUND` (404) if the owner has no such business or staff member.
   */
  @ApiDoc({
    summary: 'Deactivate a staff account',
    description: 'Signs someone who works for the business out everywhere, at once, and keeps them from signing in. They stay in the list, with isActive false. Deactivating twice is fine. Owners only.',
    response: staffSchema,
    errors: ['FORBIDDEN', 'NOT_FOUND'],
  })
  @ApiParam({ name: 'staffId', type: 'integer', description: "The person's id in the staff list (id, not userId)." })
  @Roles('owner')
  @HttpCode(HttpStatus.OK)
  @Post(':staffId/deactivate')
  deactivate(@Param() { id, staffId }: StaffParamsDto, @CurrentUser() me: AuthUser): Promise<Staff> {
    return this._staffService.setActive(me, id, staffId, false)
  }

  /**
   * `POST /businesses/:id/staff/:staffId/reactivate`: lets someone deactivated sign in again.
   *
   * @param params The ids of the business and of the person's place in it.
   * @param me The signed-in owner.
   * @returns The person, active.
   * @throws ApiException `FORBIDDEN` (403) for anyone but an owner.
   * @throws ApiException `NOT_FOUND` (404) if the owner has no such business or staff member.
   */
  @ApiDoc({
    summary: 'Reactivate a staff account',
    description: 'Lets someone deactivated sign in again, with the same password. Reactivating an active account is fine. Owners only.',
    response: staffSchema,
    errors: ['FORBIDDEN', 'NOT_FOUND'],
  })
  @ApiParam({ name: 'staffId', type: 'integer', description: "The person's id in the staff list (id, not userId)." })
  @Roles('owner')
  @HttpCode(HttpStatus.OK)
  @Post(':staffId/reactivate')
  reactivate(@Param() { id, staffId }: StaffParamsDto, @CurrentUser() me: AuthUser): Promise<Staff> {
    return this._staffService.setActive(me, id, staffId, true)
  }

  /**
   * `DELETE /businesses/:id/staff/:staffId`: deletes someone's account.
   *
   * @param params The ids of the business and of the person's place in it.
   * @param me The signed-in owner.
   * @throws ApiException `FORBIDDEN` (403) for anyone but an owner.
   * @throws ApiException `NOT_FOUND` (404) if the owner has no such business or staff member.
   */
  @ApiDoc({
    summary: 'Delete a staff account',
    description: 'Deletes the account of someone who works for the business, for good: they are signed out everywhere, and their username is free again. To keep it, deactivate it instead. Owners only.',
    errors: ['FORBIDDEN', 'NOT_FOUND'],
  })
  @ApiParam({ name: 'staffId', type: 'integer', description: "The person's id in the staff list (id, not userId)." })
  @Roles('owner')
  @Delete(':staffId')
  remove(@Param() { id, staffId }: StaffParamsDto, @CurrentUser() me: AuthUser): Promise<void> {
    return this._staffService.remove(me, id, staffId)
  }

  //#endregion
}
