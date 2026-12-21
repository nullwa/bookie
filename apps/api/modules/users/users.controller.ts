import { Controller, HttpCode, HttpStatus, Param, Post } from '@nestjs/common'
import { ApiParam, ApiTags } from '@nestjs/swagger'

import { IdParamsDto, userSchema } from '@bookie/kit'
import type { AuthUser, User } from '@bookie/kit'

import { Abilities } from '@/common/decorators/abilities.decorator'
import { ApiDoc } from '@/common/decorators/api-doc.decorator'
import { CurrentUser } from '@/common/decorators/current-user.decorator'
import { ApiException } from '@/common/exceptions/api.exception'
import { UsersService } from '@/modules/users/users.service'

/**
 * Routes under `/users`, for managing accounts: every one needs the `user:mod` ability (admins have it).
 * The work is done by {@link UsersService}.
 */
@ApiTags('Users')
@Abilities('user:mod')
@Controller('users')
export class UsersController {
  constructor(private readonly _usersService: UsersService) {}

  /** #region Activation */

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
    await this._usersService.revokeAllSessions(id)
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

  /** #endregion */
}
