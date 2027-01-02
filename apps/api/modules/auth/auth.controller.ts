import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, Query, Req, Res, UseGuards } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { ApiTags } from '@nestjs/swagger'
import type { Request, Response } from 'express'

import { ChangePasswordDto, DeleteAccountDto, ForgotPasswordDto, IdParamsDto, LoginDto, RefreshTokenDto, RegisterDto, ResendVerificationDto, ResetPasswordDto, authResponseSchema, emailVerificationPage, sessionSchema, userSchema } from '@bookie/kit'
import type { ApiErrorCode, AuthResponse, AuthUser, ClientInfo, GoogleProfile, Session, User } from '@bookie/kit'

import { ApiDoc, ApiPage, ApiRedirect } from '@/common/decorators/api-doc.decorator'
import { Client } from '@/common/decorators/client.decorator'
import { CurrentUser } from '@/common/decorators/current-user.decorator'
import { Public } from '@/common/decorators/public.decorator'
import { StrictThrottle } from '@/common/decorators/strict-throttle.decorator'
import { ApiException } from '@/common/exceptions/api.exception'
import { GoogleAuthGuard } from '@/common/guards/google-auth.guard'
import { GOOGLE_LINK_COOKIE, googleCookie, googleRoleOf } from '@/common/strategies/google.strategy'
import { readCookie } from '@/common/utils/cookie.util'
import type { Env } from '@/config/env.config'
import { AuthService } from '@/modules/auth/auth.service'

/**
 * Routes under `/auth`, all public but `change-password`, `delete-account`, `logout-all`, `sessions`,
 * `google/link`, `DELETE google` and `me`.
 * Each route's `@ApiDoc` (`@ApiPage` for the HTML page, `@ApiRedirect` for Google sign-in) is what the
 * docs show; the work is done by {@link AuthService}.
 */
@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly _authService: AuthService,
    private readonly _configService: ConfigService<Env, true>
  ) {}

  //#region Sign in

  /**
   * `POST /auth/register`: creates an account and emails it a verification link ({@link AuthService#register}).
   * Limited to 5 accounts a minute per IP address.
   *
   * @param dto The new account.
   * @returns The new user.
   */
  @ApiDoc({
    summary: 'Register',
    description:
      "Creates an account, as a client (the default) or a business owner, and emails it a link that verifies the address: returns the new user, without tokens. A client can sign in and book right away; an owner once the address is verified. A client must give a phone number (an owner may), and finds the bookings businesses made for it in GET /bookings. Managers, staff and admins can't register themselves. In development without MAIL_HOST, the email is written to the API's log. Limited to 5 accounts a minute per IP address.",
    status: HttpStatus.CREATED,
    response: userSchema,
    errors: ['EMAIL_ALREADY_USED', 'PHONE_ALREADY_USED'],
  })
  @Public()
  @StrictThrottle()
  @Post('register')
  register(@Body() dto: RegisterDto): Promise<User> {
    return this._authService.register(dto)
  }

  /**
   * `POST /auth/login`: signs in with an email and password ({@link AuthService#login}).
   * Limited to 5 attempts a minute per IP address, and 10 per 15 minutes per email.
   *
   * @param dto The email and password.
   * @returns A new pair of tokens and the user.
   */
  @ApiDoc({
    summary: 'Sign in',
    description:
      "Checks the email and password, and returns a pair of tokens and the user. A wrong password and an unknown email get the same answer. A client can sign in without verifying their email address; any other unverified account gets EMAIL_NOT_VERIFIED, and a new verification link (at most one a minute). An account that signs in with Google only gets PASSWORD_NOT_SET, and a link to choose a password (at most one a minute). Limited to 5 attempts a minute per IP address, and to 10 per 15 minutes per email address, with an account or not: past it even the right password gets TOO_MANY_REQUESTS, until the 15 minutes are over or the password is reset. A successful sign-in starts the count again.",
    response: authResponseSchema,
    errors: ['INVALID_CREDENTIALS', 'PASSWORD_NOT_SET', 'ACCOUNT_DEACTIVATED', 'EMAIL_NOT_VERIFIED'],
  })
  @Public()
  @StrictThrottle()
  @HttpCode(HttpStatus.OK)
  @Post('login')
  login(@Body() dto: LoginDto, @Client() client: ClientInfo): Promise<AuthResponse> {
    return this._authService.login(dto, client)
  }

  /**
   * `POST /auth/refresh`: swaps a refresh token for a new pair ({@link AuthService#refresh}).
   *
   * @param dto The refresh token.
   * @returns A new pair of tokens and the user.
   */
  @ApiDoc({
    summary: 'Refresh the tokens',
    description: 'Swaps a refresh token for a new pair, once the access token has expired (TOKEN_EXPIRED). A refresh token works once: keep the new one. Sending a used one again still gets a pair for 30 seconds (two tabs refreshing together, a retry); after that it counts as a theft and ends the session, on that device only.',
    response: authResponseSchema,
    errors: ['UNAUTHORIZED', 'ACCOUNT_DEACTIVATED', 'EMAIL_NOT_VERIFIED'],
  })
  @Public()
  @HttpCode(HttpStatus.OK)
  @Post('refresh')
  refresh(@Body() dto: RefreshTokenDto, @Client() client: ClientInfo): Promise<AuthResponse> {
    return this._authService.refresh(dto.refreshToken, client)
  }

  //#endregion

  //#region Google

  /**
   * `GET /auth/google`: starts Google sign-in, by redirecting to Google.
   * {@link GoogleAuthGuard} does the work: the route itself only runs if Passport didn't redirect,
   * and then sends the browser back to the web app with the error.
   *
   * @param res The response, to redirect.
   */
  @ApiRedirect({
    summary: 'Sign in with Google',
    description:
      "Open it in the browser (a link or a full-page navigation, not fetch). Redirects to Google's consent screen; Google then sends the browser to GET /auth/google/callback. Sets a short-lived httpOnly cookie that ties the callback to this browser (OAuth state and PKCE). Add ?link=1 to link a Google account after POST /auth/google/link; without it, a pending link is dropped. Add ?role=owner on the business sign-up page, to create an owner account if there is none yet: any other value, or none, creates a client, and an existing account keeps its role. Answers NOT_FOUND while GOOGLE_CLIENT is empty.",
    redirects: { [HttpStatus.FOUND]: "Google's consent screen." },
  })
  @Public()
  @UseGuards(GoogleAuthGuard)
  @Get('google')
  googleStart(@Res() res: Response): void {
    this._redirectFromGoogle(res, { error: 'GOOGLE_SIGN_IN_FAILED' })
  }

  /**
   * `GET /auth/google/callback`: where Google sends the browser back, which ends Google sign-in.
   * {@link GoogleAuthGuard} checks the `state` and reads the profile; {@link AuthService#googleSignIn}
   * finds, links or creates the account. The browser then goes to the web app, with a short-lived
   * refresh token or an error code in the URL fragment.
   *
   * With the link cookie ({@link GOOGLE_LINK_COOKIE}), the Google account is linked to the user who
   * asked for it instead ({@link AuthService#linkGoogle}), and the fragment says `linked=1`.
   *
   * @param req The request, whose `user` is the Google profile, or `null` if Google sign-in failed.
   * @param res The response, to redirect.
   * @param client Where the sign-in comes from, kept on the new session.
   */
  @ApiRedirect({
    summary: 'Google sign-in callback',
    description:
      "Google sends the browser here; don't call it yourself. Redirects to the web app at MAIL_FRONTEND_URL/auth/google/callback, with in the URL fragment either refreshToken=… (lives 2 minutes, works once: swap it at POST /auth/refresh for a normal pair) or error=<code>: GOOGLE_SIGN_IN_FAILED (the user said no, the sign-in didn't start in this browser, or Google hasn't verified the address), GOOGLE_ACCOUNT_CONFLICT or ACCOUNT_DEACTIVATED. The account is found by Google id, then by email, which links the Google account to it; otherwise a verified account is created, without a password, as a client or as the role given to GET /auth/google. Linking an account whose email was never verified removes its password and signs it out everywhere, since whoever registered it never proved they own the address. When POST /auth/google/link started the flow, the Google account is linked to that user instead, and the fragment is linked=1 (or error=GOOGLE_ACCOUNT_CONFLICT if it's linked to someone else, or the user to another Google account).",
    query: { code: 'Set by Google.', state: 'Set by Google; must match the cookie set by GET /auth/google.' },
    redirects: { [HttpStatus.FOUND]: 'The web app, with `#refreshToken=…`, `#linked=1` or `#error=<code>`.' },
  })
  @Public()
  @StrictThrottle()
  @UseGuards(GoogleAuthGuard)
  @Get('google/callback')
  async googleCallback(@Req() req: Request & { user?: GoogleProfile | null }, @Res() res: Response, @Client() client: ClientInfo): Promise<void> {
    const linkToken = readCookie(req, GOOGLE_LINK_COOKIE)
    if (linkToken) res.clearCookie(GOOGLE_LINK_COOKIE, { ...this._googleCookie(), maxAge: undefined })
    if (!req.user) return this._redirectFromGoogle(res, { error: 'GOOGLE_SIGN_IN_FAILED' })
    try {
      if (linkToken) {
        await this._authService.linkGoogle(linkToken, req.user)
        return this._redirectFromGoogle(res, { linked: '1' })
      }
      this._redirectFromGoogle(res, { refreshToken: await this._authService.googleSignIn(req.user, client, googleRoleOf(req)) })
    } catch (error) {
      if (!(error instanceof ApiException)) throw error
      this._redirectFromGoogle(res, { error: error.code })
    }
  }

  /**
   * `POST /auth/google/link`: prepares linking a Google account to the signed-in user, from the settings.
   * Sets the link cookie ({@link GOOGLE_LINK_COOKIE}); the web app then opens `GET /auth/google?link=1`.
   *
   * @param user The signed-in user.
   * @param res The response, to set the cookie on.
   */
  @ApiDoc({
    summary: 'Start linking Google',
    description:
      "First step of linking a Google account from the settings. Sets a short-lived httpOnly cookie (10 minutes): call it with fetch's credentials: 'include', since the web app and the API are on different origins. Then open GET /auth/google?link=1 in the browser; the callback links the Google account it comes back with, and sends the browser to the web app with #linked=1 or #error=<code>. The web app and the API must be on the same site (e.g. bookie.tn and api.bookie.tn) for the cookie to come back.",
  })
  @StrictThrottle()
  @HttpCode(HttpStatus.OK)
  @Post('google/link')
  startGoogleLink(@CurrentUser() user: AuthUser, @Res({ passthrough: true }) res: Response): void {
    res.cookie(GOOGLE_LINK_COOKIE, this._authService.googleLinkToken(user.id), this._googleCookie())
  }

  /**
   * `DELETE /auth/google`: unlinks the signed-in user's Google account ({@link AuthService#unlinkGoogle}).
   *
   * @param user The signed-in user.
   * @returns The user, unlinked.
   */
  @ApiDoc({
    summary: 'Unlink Google',
    description:
      'Unlinks the Google account of the signed-in user, who then signs in with their password only. Refused with PASSWORD_NOT_SET for an account without a password: it chooses one first, with "Forgot password". Unlinking an account that isn\'t linked is fine.',
    response: userSchema,
    errors: ['PASSWORD_NOT_SET'],
  })
  @Delete('google')
  unlinkGoogle(@CurrentUser() user: AuthUser): Promise<User> {
    return this._authService.unlinkGoogle(user.id)
  }

  //#endregion

  //#region Email verification

  /**
   * `GET /auth/verify-email`: the link in the verification email ({@link AuthService#verifyEmail}).
   * Opened in a browser, so it answers with an HTML page, not JSON: `200` when verified, `400` for a
   * link that isn't valid. Never cached, since its address holds the token.
   *
   * @param token The token from the link.
   * @param response The Express response, to send the page.
   */
  @ApiPage({
    summary: 'Verify an email address',
    description:
      'The link in the verification email. Opened in a browser: verifies the address and answers with an HTML page that says whether it worked. Opening it again is fine. An expired link gets a page that asks to sign in, which sends a new one.',
    query: { token: 'The token from the link in the email.' },
    pages: { [HttpStatus.OK]: 'Verified: a page that says so.', [HttpStatus.BAD_REQUEST]: "The link isn't valid or has expired: a page that says so." },
  })
  @Public()
  @Get('verify-email')
  async verifyEmail(@Query('token') token: unknown, @Res() response: Response): Promise<void> {
    const verified = typeof token === 'string' && (await this._authService.verifyEmail(token))
    response
      .status(verified ? HttpStatus.OK : HttpStatus.BAD_REQUEST)
      .set('Cache-Control', 'no-store')
      .type('html')
      .send(emailVerificationPage(verified, this._configService.get('MAIL_FRONTEND_URL', { infer: true })))
  }

  /**
   * `POST /auth/resend-verification`: emails a new verification link ({@link AuthService#resendVerification}).
   * Limited to 5 requests a minute per IP address.
   *
   * @param dto The email address.
   */
  @ApiDoc({
    summary: 'Resend the verification email',
    description:
      "Emails a new verification link to an account whose address isn't verified yet, e.g. after EMAIL_NOT_VERIFIED at sign-in or once the link has expired. Answers the same for any address, so it doesn't reveal which ones have an account. An address gets at most one email a minute (AUTH_EMAIL_COOLDOWN): requests in between send nothing. Limited to 5 requests a minute per IP address.",
  })
  @Public()
  @StrictThrottle()
  @HttpCode(HttpStatus.OK)
  @Post('resend-verification')
  resendVerification(@Body() dto: ResendVerificationDto): Promise<void> {
    return this._authService.resendVerification(dto)
  }

  //#endregion

  //#region Password

  /**
   * `POST /auth/change-password`: changes the signed-in user's password ({@link AuthService#changePassword}).
   * Signs the other devices out at once; this one stays signed in. Limited to 5 requests a minute per
   * IP address.
   *
   * @param user The signed-in user.
   * @param dto The current and the new password.
   * @returns The user.
   */
  @ApiDoc({
    summary: 'Change the password',
    description:
      'Changes the password of the signed-in user, who gives the current one. Every other session ends, so the other devices are signed out at once; this one stays signed in, with its tokens. The user is emailed that their password was changed. Limited to 5 requests a minute per IP address.',
    response: userSchema,
    errors: ['WRONG_PASSWORD', 'PASSWORD_NOT_SET'],
  })
  @StrictThrottle()
  @HttpCode(HttpStatus.OK)
  @Post('change-password')
  changePassword(@CurrentUser() user: AuthUser, @Body() dto: ChangePasswordDto): Promise<User> {
    return this._authService.changePassword(user, dto)
  }

  /**
   * `POST /auth/forgot-password`: emails a password reset link ({@link AuthService#forgotPassword}).
   * Limited to 5 requests a minute per IP address.
   *
   * @param dto The email address.
   */
  @ApiDoc({
    summary: 'Forgot password',
    description:
      "Emails a link to choose a new password. The link opens the web app (MAIL_FRONTEND_URL/reset-password?token=…), whose form sends the token to POST /auth/reset-password. Answers the same for any address, so it doesn't reveal which ones have an account. An address gets at most one email a minute (AUTH_EMAIL_COOLDOWN). Limited to 5 requests a minute per IP address.",
  })
  @Public()
  @StrictThrottle()
  @HttpCode(HttpStatus.OK)
  @Post('forgot-password')
  forgotPassword(@Body() dto: ForgotPasswordDto): Promise<void> {
    return this._authService.forgotPassword(dto)
  }

  /**
   * `POST /auth/reset-password`: sets a new password with the token of a reset link ({@link AuthService#resetPassword}).
   * Limited to 5 requests a minute per IP address.
   *
   * @param dto The token and the new password.
   */
  @ApiDoc({
    summary: 'Reset the password',
    description:
      'Sets a new password with the token from the reset link, then signs the user out of every device: they sign in again with the new password. The user is emailed that their password was changed. The link works once, and marks the email address verified. Limited to 5 requests a minute per IP address.',
    errors: ['RESET_TOKEN_INVALID'],
  })
  @Public()
  @StrictThrottle()
  @HttpCode(HttpStatus.OK)
  @Post('reset-password')
  resetPassword(@Body() dto: ResetPasswordDto): Promise<void> {
    return this._authService.resetPassword(dto)
  }

  //#endregion

  //#region Sessions

  /**
   * `POST /auth/logout`: ends the session of a refresh token ({@link AuthService#logout}).
   *
   * @param dto The refresh token of the session to end.
   */
  @ApiDoc({
    summary: 'Sign out',
    description: "Ends the refresh token's session: its refresh and access tokens stop working at once. An unknown or already revoked token is accepted too.",
  })
  @Public()
  @HttpCode(HttpStatus.OK)
  @Post('logout')
  logout(@Body() dto: RefreshTokenDto): Promise<void> {
    return this._authService.logout(dto.refreshToken)
  }

  /**
   * `POST /auth/logout-all`: ends every session of the signed-in user ({@link AuthService#logoutAll}).
   *
   * @param user The signed-in user, from the access token.
   */
  @ApiDoc({
    summary: 'Sign out everywhere',
    description: "Ends every session of the signed-in user, this one's included: their refresh and access tokens stop working at once, on every device.",
  })
  @HttpCode(HttpStatus.OK)
  @Post('logout-all')
  logoutAll(@CurrentUser() user: AuthUser): Promise<void> {
    return this._authService.logoutAll(user.id)
  }

  /**
   * `GET /auth/sessions`: the devices the signed-in user is signed in on ({@link AuthService#listSessions}).
   *
   * @param user The signed-in user.
   * @returns The sessions, the most recently used first.
   */
  @ApiDoc({
    summary: 'List my sessions',
    description:
      'The devices the signed-in user is signed in on, the most recently used first: each sign-in starts one, kept while its refresh tokens are swapped in time. userAgent and ip are those of the last sign-in or refresh; current is the session of this request.',
    response: sessionSchema.array(),
  })
  @Get('sessions')
  sessions(@CurrentUser() user: AuthUser): Promise<Session[]> {
    return this._authService.listSessions(user)
  }

  /**
   * `DELETE /auth/sessions/:id`: signs one of the user's devices out ({@link AuthService#endSession}).
   *
   * @param user The signed-in user.
   * @param params The id of the session to end.
   */
  @ApiDoc({
    summary: 'End a session',
    description: "Signs one of the signed-in user's devices out at once: the session's refresh and access tokens stop working. Ending the current session signs out here.",
    errors: ['NOT_FOUND'],
  })
  @Delete('sessions/:id')
  endSession(@CurrentUser() user: AuthUser, @Param() { id }: IdParamsDto): Promise<void> {
    return this._authService.endSession(user, id)
  }

  //#endregion

  //#region Account

  /**
   * `GET /auth/me`: the signed-in user, read from the database ({@link AuthService#profile}).
   *
   * @param user The signed-in user, from the access token.
   * @returns The user, up to date.
   */
  @ApiDoc({
    summary: 'My profile',
    description: 'The signed-in user, read from the database: every field, always up to date, unlike the role and abilities inside the access token.',
    response: userSchema,
  })
  @Get('me')
  profile(@CurrentUser() user: AuthUser): Promise<User> {
    return this._authService.profile(user.id)
  }

  /**
   * `POST /auth/delete-account`: deletes the signed-in user's account ({@link AuthService#deleteAccount}).
   * Limited to 5 requests a minute per IP address.
   *
   * @param user The signed-in user.
   * @param dto The current password.
   */
  @ApiDoc({
    summary: 'Delete my account',
    description:
      'Deletes the account of the signed-in user for good, who gives their password: every session ends at once, and the email address is free to register again. Past bookings are kept without their name, phone or email. Refused while they, or the businesses they own, have bookings to come (CONFLICT). The user is emailed about it. Refused with PASSWORD_NOT_SET for an account without a password: it chooses one first, with "Forgot password". Admins, managers and staff get FORBIDDEN: staff accounts are managed by their business. Limited to 5 requests a minute per IP address.',
    errors: ['WRONG_PASSWORD', 'PASSWORD_NOT_SET', 'FORBIDDEN', 'CONFLICT'],
  })
  @StrictThrottle()
  @HttpCode(HttpStatus.OK)
  @Post('delete-account')
  deleteAccount(@CurrentUser() user: AuthUser, @Body() dto: DeleteAccountDto): Promise<void> {
    return this._authService.deleteAccount(user, dto)
  }

  //#endregion

  //#region Helpers

  /**
   * Ends Google sign-in by sending the browser to the web app (`MAIL_FRONTEND_URL/auth/google/callback`).
   * The outcome goes in the URL fragment, which browsers never send to a server or in a `Referer`.
   *
   * @param res The response, to redirect.
   * @param outcome The short-lived refresh token, `linked`, or the error code.
   */
  private _redirectFromGoogle(res: Response, outcome: { refreshToken: string } | { linked: '1' } | { error: ApiErrorCode }): void {
    res.setHeader('Cache-Control', 'no-store')
    res.redirect(`${this._configService.get('MAIL_FRONTEND_URL', { infer: true })}/auth/google/callback#${new URLSearchParams(outcome).toString()}`)
  }

  /**
   * The options of the Google cookies, `Secure` in production.
   *
   * @returns The options, from {@link googleCookie}.
   */
  private _googleCookie() {
    return googleCookie(this._configService.get('APP_ENV', { infer: true }) === 'production', this._configService.get('API_PATH', { infer: true }))
  }

  //#endregion
}
