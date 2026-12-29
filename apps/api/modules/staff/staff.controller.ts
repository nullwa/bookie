import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post, Query } from '@nestjs/common'
import { ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger'

import { CreateStaffDto, IdParamsDto, ListStaffDto, ResetStaffPasswordDto, UpdateStaffDto, staffSchema, staffWithBookingsSchema, workplaceSchema } from '@bookie/kit'
import type { AuthUser, Staff, StaffWithBookings, Workplace } from '@bookie/kit'

import { Abilities } from '@/common/decorators/abilities.decorator'
import { ApiDoc } from '@/common/decorators/api-doc.decorator'
import { CurrentUser } from '@/common/decorators/current-user.decorator'
import { Roles } from '@/common/decorators/roles.decorator'
import { StrictThrottle } from '@/common/decorators/strict-throttle.decorator'
import { StaffService } from '@/modules/staff/staff.service'

/**
 * Routes under `/staff`, about the people who work for a business.
 * `:id` is a person's place in a business, which also says which business it is. Creating and listing
 * name the business with `businessId`.
 *
 * Each route needs a `staff:*` ability, but `/staff/me`, for the people themselves. A business the user
 * isn't part of, or its staff, answers `NOT_FOUND`, as if it didn't exist. The work is done by
 * {@link StaffService}.
 */
@ApiTags('Staff')
@Controller('staff')
export class StaffController {
  constructor(private readonly _staffService: StaffService) {}

  //#region Staff

  /**
   * `POST /staff`: creates the account of someone who works for a business.
   * Limited to 5 accounts a minute per IP address.
   *
   * @param me The signed-in user.
   * @param dto The new account, and its business.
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
  create(@CurrentUser() me: AuthUser, @Body() dto: CreateStaffDto): Promise<Staff> {
    return this._staffService.create(me, dto)
  }

  /**
   * `GET /staff`: the people who work for a business.
   *
   * @param query The id of the business.
   * @param me The signed-in user.
   * @returns The staff, in the order they were added.
   * @throws ApiException `FORBIDDEN` (403) without the `staff:view` ability.
   * @throws ApiException `NOT_FOUND` (404) if the user isn't part of such a business.
   */
  @ApiDoc({
    summary: 'List the staff',
    description: 'Everyone who works for a business, in the order they were added: its owner first, then managers and staff. For the people of that business. Their id is what services name in staffIds.',
    response: staffSchema.array(),
    errors: ['VALIDATION_FAILED', 'FORBIDDEN', 'NOT_FOUND'],
  })
  @ApiQuery({ name: 'businessId', type: 'integer', description: "The business's id." })
  @Abilities('staff:view')
  @Get()
  list(@Query() { businessId }: ListStaffDto, @CurrentUser() me: AuthUser): Promise<Staff[]> {
    return this._staffService.list(me, businessId)
  }

  /**
   * `PATCH /staff/:id`: makes someone a manager, or a plain staff member.
   *
   * @param params The id of the person's place in the business.
   * @param me The signed-in owner.
   * @param dto The new role.
   * @returns The person, with the new role.
   * @throws ApiException `FORBIDDEN` (403) for anyone but an owner.
   * @throws ApiException `NOT_FOUND` (404) if the owner has no such staff member.
   */
  @ApiDoc({
    summary: 'Change a role',
    description: 'Makes someone who works for the business a manager, or a plain staff member. Their rights change at once. Owners only.',
    response: staffSchema,
    errors: ['FORBIDDEN', 'NOT_FOUND'],
  })
  @ApiParam({ name: 'id', type: 'integer', description: "The person's id in the staff list (id, not userId)." })
  @Abilities('staff:view')
  @Roles('owner')
  @Patch(':id')
  updateRole(@Param() { id }: IdParamsDto, @CurrentUser() me: AuthUser, @Body() dto: UpdateStaffDto): Promise<Staff> {
    return this._staffService.setRole(me, id, dto.role)
  }

  /**
   * `POST /staff/:id/reset-password`: gives someone a new password.
   *
   * @param params The id of the person's place in the business.
   * @param me The signed-in user.
   * @param dto The new password.
   * @returns The person.
   * @throws ApiException `FORBIDDEN` (403) without the `staff:mod` ability, or for anyone but the owner on
   * a manager's account.
   * @throws ApiException `NOT_FOUND` (404) if there is no such staff member, or the user isn't part of their business.
   */
  @ApiDoc({
    summary: "Reset someone's password",
    description: "Gives someone who works for the business a new password, e.g. when they forgot theirs: staff accounts have no inbox for a reset link. They are signed out everywhere. Needs the staff:mod ability; only the owner resets a manager's. Limited to 5 requests a minute per IP address.",
    response: staffSchema,
    errors: ['FORBIDDEN', 'NOT_FOUND'],
  })
  @ApiParam({ name: 'id', type: 'integer', description: "The person's id in the staff list (id, not userId)." })
  @Abilities('staff:mod')
  @StrictThrottle()
  @HttpCode(HttpStatus.OK)
  @Post(':id/reset-password')
  resetPassword(@Param() { id }: IdParamsDto, @CurrentUser() me: AuthUser, @Body() dto: ResetStaffPasswordDto): Promise<Staff> {
    return this._staffService.resetPassword(me, id, dto.password)
  }

  /**
   * `POST /staff/:id/deactivate`: deactivates someone's account.
   *
   * @param params The id of the person's place in the business.
   * @param me The signed-in owner.
   * @returns The person, deactivated, and the bookings to come they still have.
   * @throws ApiException `FORBIDDEN` (403) for anyone but an owner.
   * @throws ApiException `NOT_FOUND` (404) if the owner has no such staff member.
   */
  @ApiDoc({
    summary: 'Deactivate a staff account',
    description: 'Signs someone who works for the business out everywhere, at once, and keeps them from signing in. They stay in the list, with isActive false. Their bookings to come are not cancelled: they are listed in bookings, to give to someone else, move or cancel. One nobody has taken goes to someone else if possible. Deactivating twice is fine. Owners only.',
    response: staffWithBookingsSchema,
    errors: ['FORBIDDEN', 'NOT_FOUND'],
  })
  @ApiParam({ name: 'id', type: 'integer', description: "The person's id in the staff list (id, not userId)." })
  @Abilities('staff:view')
  @Roles('owner')
  @HttpCode(HttpStatus.OK)
  @Post(':id/deactivate')
  deactivate(@Param() { id }: IdParamsDto, @CurrentUser() me: AuthUser): Promise<StaffWithBookings> {
    return this._staffService.deactivate(me, id)
  }

  /**
   * `POST /staff/:id/reactivate`: lets someone deactivated sign in again.
   *
   * @param params The id of the person's place in the business.
   * @param me The signed-in owner.
   * @returns The person, active.
   * @throws ApiException `FORBIDDEN` (403) for anyone but an owner.
   * @throws ApiException `NOT_FOUND` (404) if the owner has no such staff member.
   */
  @ApiDoc({
    summary: 'Reactivate a staff account',
    description: 'Lets someone deactivated sign in again, with the same password. Reactivating an active account is fine. Owners only.',
    response: staffSchema,
    errors: ['FORBIDDEN', 'NOT_FOUND'],
  })
  @ApiParam({ name: 'id', type: 'integer', description: "The person's id in the staff list (id, not userId)." })
  @Abilities('staff:view')
  @Roles('owner')
  @HttpCode(HttpStatus.OK)
  @Post(':id/reactivate')
  reactivate(@Param() { id }: IdParamsDto, @CurrentUser() me: AuthUser): Promise<Staff> {
    return this._staffService.reactivate(me, id)
  }

  /**
   * `DELETE /staff/:id`: deletes someone's account.
   *
   * @param params The id of the person's place in the business.
   * @param me The signed-in owner.
   * @throws ApiException `FORBIDDEN` (403) for anyone but an owner.
   * @throws ApiException `NOT_FOUND` (404) if the owner has no such staff member.
   */
  @ApiDoc({
    summary: 'Delete a staff account',
    description: 'Deletes the account of someone who works for the business, for good: they are signed out everywhere, and their username is free again. Their past bookings are kept, with their name. Refused while they have bookings to come (CONFLICT). To keep it, deactivate it instead. Owners only.',
    errors: ['FORBIDDEN', 'NOT_FOUND', 'CONFLICT'],
  })
  @ApiParam({ name: 'id', type: 'integer', description: "The person's id in the staff list (id, not userId)." })
  @Abilities('staff:view')
  @Roles('owner')
  @Delete(':id')
  remove(@Param() { id }: IdParamsDto, @CurrentUser() me: AuthUser): Promise<void> {
    return this._staffService.remove(me, id)
  }

  //#endregion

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
