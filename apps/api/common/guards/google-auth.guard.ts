import { Injectable, Logger } from '@nestjs/common'
import type { ExecutionContext } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { AuthGuard } from '@nestjs/passport'

import type { GoogleProfile } from '@bookie/kit'

import { ApiException } from '@/common/exceptions/api.exception'
import type { Env } from '@/config/env.config'

/**
 * Runs Passport's `google` strategy (`GoogleStrategy`) on `GET /auth/google` and its callback.
 * - On the first route the strategy redirects to Google, and the route itself never runs.
 * - On the callback a failure (the user said no, a bad `state`, Google refused the code) doesn't
 *   throw: `request.user` is `null`, and the route redirects to the web app with the error.
 */
@Injectable()
export class GoogleAuthGuard extends AuthGuard('google') {
  private readonly _logger = new Logger(GoogleAuthGuard.name)

  /**
   * Reads whether Google sign-in is set up.
   *
   * @param _configService The validated environment.
   */
  constructor(private readonly _configService: ConfigService<Env, true>) {
    super()
  }

  /**
   * Runs the strategy, unless Google sign-in is off.
   *
   * @param context The current request.
   * @returns `true` when the route may run.
   * @throws ApiException `NOT_FOUND` (404) while `GOOGLE_CLIENT` is empty.
   */
  override canActivate(context: ExecutionContext) {
    if (!this._configService.get('GOOGLE_CLIENT', { infer: true })) throw new ApiException('NOT_FOUND', 'Google sign-in is off.')
    return super.canActivate(context)
  }

  /**
   * Turns Passport's outcome into the Google profile, or `null` on a failure, which is logged.
   *
   * @param error An error while talking to Google.
   * @param profile The profile the strategy gave, or `false`.
   * @returns The profile for `request.user`, or `null`.
   */
  override handleRequest<TUser = GoogleProfile>(error: unknown, profile: TUser | false): TUser | null {
    if (error) this._logger.warn(`Google sign-in failed: ${error instanceof Error ? error.message : JSON.stringify(error)}`)
    return profile || null
  }
}
