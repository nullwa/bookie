import { Body, Controller, HttpCode, HttpStatus, Param, Patch, Post } from '@nestjs/common'
import { ApiParam, ApiTags } from '@nestjs/swagger'

import { IdParamsDto, UpdatePlanDto, UpdateUserDto, userSchema } from '@bookie/kit'
import type { AuthUser, User } from '@bookie/kit'

import { Abilities } from '@/common/decorators/abilities.decorator'
import { ApiDoc } from '@/common/decorators/api-doc.decorator'
import { CurrentUser } from '@/common/decorators/current-user.decorator'
import { ApiException } from '@/common/exceptions/api.exception'
import { UsersService } from '@/modules/users/users.service'

/**
 * Routes under `/users`, for managing accounts. The work is done by {@link UsersService}.
 * Every one needs the `user:mod` ability (admins have it), but `/users/me`, for anyone's own account.
 */
@ApiTags('Users')
@Abilities('user:mod')
@Controller('users')
export class UsersController {
  constructor(private readonly _usersService: UsersService) {}

  //#region Own profile

  /**
   * `PATCH /users/me`: changes the signed-in user's own profile.
   * For every role: the empty `@Abilities()` lifts the one of the controller.
   *
   * @param me The signed-in user.
   * @param dto The fields to change.
   * @returns The user as they are now.
   * @throws ApiException `UNAUTHORIZED` (401) if the account was deleted in the meantime.
   * @throws ApiException `PHONE_ALREADY_USED` (409) if another account has the phone number.
   */
  @ApiDoc({
    summary: 'Update my profile',
    description:
      "Changes the signed-in user's first name, last name, phone number or picture: only the fields sent. Send avatarUrl or phone null to remove it. A new phone number brings the bookings businesses made for it, and answers PHONE_ALREADY_USED if another account has it. For every role. The email address, role, abilities and plan can't be changed here (VALIDATION_FAILED); the password has its own route, POST /auth/change-password. Read the profile with GET /auth/me.",
    response: userSchema,
    errors: ['PHONE_ALREADY_USED'],
  })
  @Abilities()
  @Patch('me')
  async updateMe(@CurrentUser() me: AuthUser, @Body() dto: UpdateUserDto): Promise<User> {
    const user = await this._usersService.update(me.id, dto)
    if (!user) throw new ApiException('UNAUTHORIZED')
    return user
  }

  //#endregion

  //#region Activation

  /**
   * `POST /users/:id/deactivate`: deactivates an account and signs it out everywhere.
   * Its access tokens stop working at once: every request reads the account (`AuthJwtStrategy`).
   *
   * @param params The id of the user to deactivate.
   * @param me The signed-in user, who can't deactivate themselves.
   * @returns The user, deactivated.
   * @throws ApiException `FORBIDDEN` (403) for the signed-in user's own account.
   * @throws ApiException `NOT_FOUND` (404) if there is no such user.
   */
  @ApiDoc({
    summary: 'Deactivate an account',
    description:
      "Deactivates an account: it can no longer sign in, refresh its tokens or read its profile (ACCOUNT_DEACTIVATED), and every session of it ends. Its access tokens stop working at once (ACCOUNT_DEACTIVATED on the next request). Needs the user:mod ability. You can't deactivate your own account. Deactivating twice is fine.",
    response: userSchema,
    errors: ['FORBIDDEN', 'NOT_FOUND'],
  })
  @ApiParam({ name: 'id', type: 'integer', description: "The user's id." })
  @HttpCode(HttpStatus.OK)
  @Post(':id/deactivate')
  async deactivate(@Param() { id }: IdParamsDto, @CurrentUser() me: AuthUser): Promise<User> {
    if (id === me.id) throw new ApiException('FORBIDDEN', "You can't deactivate your own account.")
    const user = await this._usersService.setActive(id, false)
    if (!user) throw new ApiException('NOT_FOUND', 'This user does not exist.')
    return user
  }

  /**
   * `POST /users/:id/reactivate`: lets a deactivated account sign in again.
   *
   * @param params The id of the user to reactivate.
   * @returns The user, active.
   * @throws ApiException `NOT_FOUND` (404) if there is no such user.
   */
  @ApiDoc({
    summary: 'Reactivate an account',
    description: 'Lets a deactivated account sign in again. Needs the user:mod ability. Reactivating an active account is fine.',
    response: userSchema,
    errors: ['NOT_FOUND'],
  })
  @ApiParam({ name: 'id', type: 'integer', description: "The user's id." })
  @HttpCode(HttpStatus.OK)
  @Post(':id/reactivate')
  async reactivate(@Param() { id }: IdParamsDto): Promise<User> {
    const user = await this._usersService.setActive(id, true)
    if (!user) throw new ApiException('NOT_FOUND', 'This user does not exist.')
    return user
  }

  //#endregion

  //#region Plan

  /**
   * `PATCH /users/:id/plan`: puts an owner on a plan.
   *
   * @param params The id of the owner.
   * @param dto The new plan.
   * @returns The owner, on the new plan.
   * @throws ApiException `NOT_FOUND` (404) if there is no such user, or they aren't an owner.
   */
  @ApiDoc({
    summary: "Change an owner's plan",
    description:
      "Puts an owner on a plan: standard allows one business, enterprise any number. Applies at once. Needs the user:mod ability. Moving to a lower plan deletes nothing: the owner keeps their businesses, but can't add any while over the limit.",
    response: userSchema,
    errors: ['FORBIDDEN', 'NOT_FOUND'],
  })
  @ApiParam({ name: 'id', type: 'integer', description: "The owner's id." })
  @Patch(':id/plan')
  async updatePlan(@Param() { id }: IdParamsDto, @Body() dto: UpdatePlanDto): Promise<User> {
    const user = await this._usersService.setPlan(id, dto.plan)
    if (!user) throw new ApiException('NOT_FOUND', 'This owner does not exist.')
    return user
  }

  //#endregion
}
