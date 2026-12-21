import { randomUUID } from 'node:crypto'

import { Injectable, Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { JwtService } from '@nestjs/jwt'

import { passwordChangedMail, passwordResetMail, passwordSetupMail, verificationMail } from '@bookie/kit'
import type {
  AccessTokenPayload,
  AuthResponse,
  AuthTokens,
  AuthUser,
  ChangePasswordDto,
  ClientInfo,
  EmailVerificationTokenPayload,
  ForgotPasswordDto,
  GoogleLinkTokenPayload,
  GoogleProfile,
  LoginDto,
  MailMessage,
  PasswordResetTokenPayload,
  RefreshTokenPayload,
  RegisterDto,
  ResendVerificationDto,
  ResetPasswordDto,
  Session,
  User,
} from '@bookie/kit'

import { ApiException } from '@/common/exceptions/api.exception'
import { GOOGLE_FLOW_TTL } from '@/common/strategies/google.strategy'
import type { Env } from '@/config/env.config'
import { MailService } from '@/modules/mail/mail.service'
import { UsersService } from '@/modules/users/users.service'

/**
 * Signs users in (with a password or Google) and out, verifies their email address, changes and resets
 * passwords, links Google accounts, lists and ends sessions, and gives and swaps their tokens.
 * Accounts, sessions and stored refresh tokens are read and written through {@link UsersService}, emails sent
 * through {@link MailService}; Google's side of Google sign-in is Passport's (`GoogleStrategy`). This
 * service only decides who gets tokens and answers the failures with an {@link ApiException}.
 */
@Injectable()
export class AuthService {
  private readonly _logger = new Logger(AuthService.name)

  constructor(
    private readonly _usersService: UsersService,
    private readonly _mailService: MailService,
    private readonly _jwtService: JwtService,
    private readonly _configService: ConfigService<Env, true>
  ) {}

  /** #region Sign in */

  /**
   * Creates a client or owner account, and emails it a verification link in the background.
   * No tokens yet: the user signs in once the address is verified.
   *
   * @param dto The new account, already validated by `registerSchema`.
   * @returns The new user, without its password.
   * @throws QueryFailedError when the email is taken; the exception filter answers it as
   * `EMAIL_ALREADY_USED` (see {@link UsersService#create}).
   */
  async register(dto: RegisterDto): Promise<User> {
    const user = await this._usersService.create(dto)
    void this._sendVerificationMail(user)
    return user
  }

  /**
   * Checks the email and password, then gives the user their tokens.
   * An unknown email and a wrong password get the same answer. A deactivated account or an unverified
   * address is only told so once the password is right, so the answer reveals nothing to someone who
   * doesn't know it. An unverified address also gets a new verification link (within the cooldown).
   *
   * An active account that signs in with Google only has no password to check: it's told so, and
   * emailed a link to choose one (within the cooldown), the same link as a password reset.
   *
   * @param dto The email and password, already validated by `loginSchema`.
   * @param client Where the sign-in comes from, kept on the new session.
   * @returns A new pair of tokens and the user.
   * @throws ApiException `INVALID_CREDENTIALS` (401) for an unknown email or a wrong password.
   * @throws ApiException `PASSWORD_NOT_SET` (401) for an active account without a password.
   * @throws ApiException `ACCOUNT_DEACTIVATED` (403) for a deactivated account.
   * @throws ApiException `EMAIL_NOT_VERIFIED` (403) while the email address isn't verified.
   */
  async login(dto: LoginDto, client: ClientInfo): Promise<AuthResponse> {
    const user = await this._usersService.checkPassword(dto.email, dto.password)
    if (!user) {
      const passwordless = await this._usersService.findByEmail(dto.email)
      if (passwordless?.isActive && !(await this._usersService.hasPassword(passwordless.id))) {
        void this._sendPasswordResetMail(passwordless)
        throw new ApiException('PASSWORD_NOT_SET')
      }
      throw new ApiException('INVALID_CREDENTIALS')
    }
    if (user.isActive && !user.emailVerifiedAt) void this._sendVerificationMail(user)
    this._assertCanSignIn(user)
    const ttl = this._configService.get('AUTH_REFRESH_TTL', { infer: true })
    const sessionId = await this._usersService.startSession(user.id, client, new Date(Date.now() + ttl * 1000))
    return { ...(await this._generateTokens(user, sessionId, client)), user }
  }

  /**
   * Signs in the user Google vouched for, creating or linking the account if needed.
   * The account is found by Google id, then by email, which links it; or a verified `client` account
   * is created (see {@link UsersService#signInWithGoogle}). Google must have verified the address.
   *
   * The sign-in ends with a browser redirect, not a JSON answer, so the web app gets a refresh token
   * that lives 120 seconds and swaps it at `POST /auth/refresh` for a normal pair, in the same session.
   * Like every refresh token it works once, so a copy left in the browser's history is worthless.
   *
   * @param profile What Google's profile says, from `GoogleStrategy`.
   * @param client Where the sign-in comes from, kept on the new session.
   * @returns The short-lived refresh token to hand to the web app.
   * @throws ApiException `GOOGLE_SIGN_IN_FAILED` (401) for an address Google hasn't verified.
   * @throws ApiException `GOOGLE_ACCOUNT_CONFLICT` (409) for an email already linked to another
   * Google account.
   * @throws ApiException `ACCOUNT_DEACTIVATED` (403) for a deactivated account.
   */
  async googleSignIn(profile: GoogleProfile, client: ClientInfo): Promise<string> {
    if (!profile.emailVerified) throw new ApiException('GOOGLE_SIGN_IN_FAILED', "Your Google account's email address isn't verified.")

    const user = await this._usersService.signInWithGoogle(profile)
    if (!user) throw new ApiException('GOOGLE_ACCOUNT_CONFLICT')
    this._assertCanSignIn(user)
    const sessionId = await this._usersService.startSession(user.id, client, new Date(Date.now() + 120_000))
    return this._issueRefreshToken(user, sessionId, 120, client)
  }

  /**
   * Swaps a refresh token for a new pair, in the same session.
   * The refresh token works once: it's marked used here, and a second use signs the user out of every
   * device, since a reused token means a stolen one (see {@link UsersService#consumeToken}). The user
   * is read again, so a role change applies now.
   *
   * @param refreshToken The refresh token sign-in or the last refresh gave.
   * @param client Where the request comes from, recorded on the session.
   * @returns A new pair of tokens and the user.
   * @throws ApiException `UNAUTHORIZED` (401) for a token that is invalid, expired, not a refresh
   * token, already used or signed out, or whose user was deleted.
   * @throws ApiException `ACCOUNT_DEACTIVATED` (403) for a deactivated account.
   * @throws ApiException `EMAIL_NOT_VERIFIED` (403) if the email address is no longer verified.
   */
  async refresh(refreshToken: string, client: ClientInfo): Promise<AuthResponse> {
    const payload = await this._jwtService.verifyAsync<RefreshTokenPayload>(refreshToken, { secret: this._configService.get('AUTH_JWT_REFRESH_SECRET', { infer: true }) }).catch(() => null)
    const consumed = payload?.purpose === 'refresh' ? await this._usersService.consumeToken(refreshToken) : null
    if (!consumed) throw new ApiException('UNAUTHORIZED')

    const user = await this._usersService.findById(consumed.userId)
    if (!user) throw new ApiException('UNAUTHORIZED')
    this._assertCanSignIn(user)
    return { ...(await this._generateTokens(user, consumed.sessionId, client)), user }
  }

  /** #endregion */

  /** #region Email verification */

  /**
   * Verifies an email address with the token of a verification link.
   * The token must be valid, unexpired, meant for email verification, and for the address the account
   * has now. Opening the link again is fine.
   *
   * @param token The token from the link.
   * @returns `true` if the address is verified; `false` for a token that isn't valid (any reason).
   */
  async verifyEmail(token: string): Promise<boolean> {
    const payload = await this._jwtService.verifyAsync<EmailVerificationTokenPayload>(token).catch(() => null)
    if (payload?.purpose !== 'email-verification') return false
    return this._usersService.verifyEmail(Number(payload.sub), payload.email)
  }

  /**
   * Emails a new verification link, for a user who lost theirs or let it expire.
   * Only to an active account whose address isn't verified yet, and at most once per
   * `AUTH_EMAIL_COOLDOWN`. The answer is the same whatever the email, and everything after
   * the lookup happens in the background, so neither the answer nor its timing reveals whether an
   * account exists.
   *
   * @param dto The email address, already validated by `resendVerificationSchema`.
   */
  async resendVerification(dto: ResendVerificationDto): Promise<void> {
    const user = await this._usersService.findByEmail(dto.email)
    if (user?.isActive && !user.emailVerifiedAt) void this._sendVerificationMail(user)
  }

  /**
   * Sends a user the verification link, unless one was sent within `AUTH_EMAIL_COOLDOWN`.
   * The link carries a token signed with `AUTH_JWT_SECRET`, valid for `AUTH_EMAIL_VERIFICATION_TTL`,
   * that only verifies this address ({@link EmailVerificationTokenPayload}). Runs in the background
   * (see {@link AuthService#_sendSafely}).
   *
   * @param user The user to write to.
   */
  private _sendVerificationMail(user: User): Promise<void> {
    return this._sendSafely(user, 'verification', async () => {
      if (!(await this._usersService.claimVerificationEmail(user.id, this._configService.get('AUTH_EMAIL_COOLDOWN', { infer: true })))) return

      const validFor = this._configService.get('AUTH_EMAIL_VERIFICATION_TTL', { infer: true })
      const payload: EmailVerificationTokenPayload = { sub: String(user.id), email: user.email, purpose: 'email-verification' }
      const link = `${this._configService.get('API_URL', { infer: true })}/auth/verify-email?token=${this._jwtService.sign(payload, { expiresIn: validFor })}`
      return verificationMail(user, { link, validFor, supportEmail: this._configService.get('MAIL_SUPPORT_EMAIL', { infer: true }) })
    })
  }

  /** #endregion */

  /** #region Password */

  /**
   * Changes the signed-in user's password, once the current one is checked.
   * Every other session is ended, so the other devices are signed out at once; this one stays signed
   * in. The user is emailed about it, in the background ({@link AuthService#_sendPasswordChangedMail}).
   *
   * @param me The signed-in user, and the session to keep.
   * @param dto The current and the new password, already validated by `changePasswordSchema`.
   * @returns The user.
   * @throws ApiException `UNAUTHORIZED` (401) if the user was deleted since the token was given.
   * @throws ApiException `ACCOUNT_DEACTIVATED` (403) for a deactivated account.
   * @throws ApiException `WRONG_PASSWORD` (400) if the current password is wrong.
   * @throws ApiException `PASSWORD_NOT_SET` (401) for an account that signs in with Google only: it
   * chooses a first password with a reset link (`POST /auth/forgot-password`).
   */
  async changePassword(me: AuthUser, dto: ChangePasswordDto): Promise<User> {
    const user = await this._usersService.changePassword(me.id, dto.currentPassword, dto.password)
    if (!user) {
      if (await this._usersService.hasPassword(me.id)) throw new ApiException('WRONG_PASSWORD')
      throw new ApiException('PASSWORD_NOT_SET', 'This account signs in with Google: choose a first password with "Forgot password".')
    }

    await this._usersService.revokeAllSessions(user.id, me.sessionId)
    void this._sendPasswordChangedMail(user)
    return user
  }

  /**
   * Emails a password reset link, for a user who forgot their password.
   * Only to an active account, and at most once per `AUTH_EMAIL_COOLDOWN`. The answer is the same
   * whatever the email, and everything after the lookup happens in the background, so neither the
   * answer nor its timing reveals whether an account exists.
   *
   * @param dto The email address, already validated by `forgotPasswordSchema`.
   */
  async forgotPassword(dto: ForgotPasswordDto): Promise<void> {
    const user = await this._usersService.findByEmail(dto.email)
    if (user?.isActive) void this._sendPasswordResetMail(user)
  }

  /**
   * Sets a new password with the token of a reset link, then signs the user out of every device.
   * The token works once: setting the password changes the stamp it carries
   * ({@link PasswordResetTokenPayload}). The address is marked verified too, since the link proved the
   * user reads it.
   *
   * @param dto The token and the new password, already validated by `resetPasswordSchema`.
   * @throws ApiException `RESET_TOKEN_INVALID` (400) for a token that is invalid, expired, not a reset
   * token, or already used.
   */
  async resetPassword(dto: ResetPasswordDto): Promise<void> {
    const payload = await this._jwtService.verifyAsync<PasswordResetTokenPayload>(dto.token).catch(() => null)
    const user = payload?.purpose === 'password-reset' ? await this._usersService.resetPassword(Number(payload.sub), payload.stamp, dto.password) : null
    if (!user) throw new ApiException('RESET_TOKEN_INVALID')
    await this._usersService.revokeAllSessions(user.id)
    void this._sendPasswordChangedMail(user)
  }

  /**
   * Sends a user the password reset link, unless one was sent within `AUTH_EMAIL_COOLDOWN`.
   * The link opens the web app (`MAIL_FRONTEND_URL/reset-password?token=…`), whose form sends the token
   * and the new password to `POST /auth/reset-password`. The token is signed with `AUTH_JWT_SECRET` and
   * valid for `MAIL_RESET_PASSWORD_VALIDITY`. Runs in the background (see {@link AuthService#_sendSafely}).
   * An account without a password (Google only) gets the same link, worded to choose a first password.
   *
   * @param user The user to write to.
   */
  private _sendPasswordResetMail(user: User): Promise<void> {
    return this._sendSafely(user, 'password reset', async () => {
      if (!(await this._usersService.claimPasswordResetEmail(user.id, this._configService.get('AUTH_EMAIL_COOLDOWN', { infer: true })))) return
      const stamp = await this._usersService.passwordStampOf(user.id)
      if (stamp === null) return

      const validFor = this._configService.get('MAIL_RESET_PASSWORD_VALIDITY', { infer: true })
      const payload: PasswordResetTokenPayload = { sub: String(user.id), stamp, purpose: 'password-reset' }
      const link = `${this._configService.get('MAIL_FRONTEND_URL', { infer: true })}/reset-password?token=${this._jwtService.sign(payload, { expiresIn: validFor })}`
      const mail = (await this._usersService.hasPassword(user.id)) ? passwordResetMail : passwordSetupMail
      return mail(user, { link, validFor, supportEmail: this._configService.get('MAIL_SUPPORT_EMAIL', { infer: true }) })
    })
  }

  /**
   * Tells a user their password was just changed, with a link to reset it in case it wasn't them.
   * The link opens the web app's "forgot password" page (`MAIL_FRONTEND_URL/forgot-password`). No
   * cooldown: it follows a change that already needed the password or a reset link. Runs in the
   * background (see {@link AuthService#_sendSafely}).
   *
   * @param user The user to write to.
   */
  private _sendPasswordChangedMail(user: User): Promise<void> {
    return this._sendSafely(user, 'password changed', async () => {
      const link = `${this._configService.get('MAIL_FRONTEND_URL', { infer: true })}/forgot-password`
      return passwordChangedMail(user, { link, supportEmail: this._configService.get('MAIL_SUPPORT_EMAIL', { infer: true }) })
    })
  }

  /** #endregion */

  /** #region Sign out */

  /**
   * Signs out on one device: the session the refresh token belongs to ends, with its access tokens.
   * An unknown token is ignored, so signing out twice is fine.
   *
   * @param refreshToken The refresh token of the session to end.
   */
  async logout(refreshToken: string): Promise<void> {
    await this._usersService.endSessionOf(refreshToken)
  }

  /**
   * Signs the user out of every device at once: every session ends, this one's included.
   *
   * @param userId The signed-in user.
   */
  async logoutAll(userId: number): Promise<void> {
    await this._usersService.revokeAllSessions(userId)
  }

  /** #endregion */

  /** #region Sessions */

  /**
   * The devices the signed-in user is signed in on, the most recently used first.
   *
   * @param me The signed-in user; their session is marked `current`.
   * @returns The sessions.
   */
  listSessions(me: AuthUser): Promise<Session[]> {
    return this._usersService.listSessions(me.id, me.sessionId)
  }

  /**
   * Signs one of the user's devices out at once, e.g. a lost phone.
   * Ending the current session is fine: it's signing out here.
   *
   * @param me The signed-in user, who may only end their own sessions.
   * @param sessionId The session to end.
   * @throws ApiException `NOT_FOUND` (404) if the user has no such session.
   */
  async endSession(me: AuthUser, sessionId: number): Promise<void> {
    if (!(await this._usersService.endSession(me.id, sessionId))) throw new ApiException('NOT_FOUND', 'This session does not exist.')
  }

  /** #endregion */

  /** #region Google link */

  /**
   * The token that lets the next Google sign-in link a Google account to the signed-in user.
   * The controller puts it in an `httpOnly` cookie, never in a URL, so it can't leak from the
   * browser's history. It lives as long as a Google sign-in may take (`GOOGLE_FLOW_TTL`).
   *
   * @param userId The signed-in user.
   * @returns The token ({@link GoogleLinkTokenPayload}).
   */
  googleLinkToken(userId: number): string {
    const payload: GoogleLinkTokenPayload = { sub: String(userId), purpose: 'google-link' }
    return this._jwtService.sign(payload, { expiresIn: GOOGLE_FLOW_TTL })
  }

  /**
   * Links the Google account the user just signed in to, at the end of the link flow.
   * See {@link UsersService#linkGoogle} for when it's refused.
   *
   * @param linkToken The token from the link cookie.
   * @param profile What Google's profile says, from `GoogleStrategy`.
   * @returns The user, linked.
   * @throws ApiException `GOOGLE_SIGN_IN_FAILED` (401) for a link token that is invalid or expired.
   * @throws ApiException `ACCOUNT_DEACTIVATED` (403) for a deactivated or deleted account.
   * @throws ApiException `GOOGLE_ACCOUNT_CONFLICT` (409) if this Google account is linked to someone
   * else, or the user to another Google account.
   */
  async linkGoogle(linkToken: string, profile: GoogleProfile): Promise<User> {
    const payload = await this._jwtService.verifyAsync<GoogleLinkTokenPayload>(linkToken).catch(() => null)
    if (payload?.purpose !== 'google-link') throw new ApiException('GOOGLE_SIGN_IN_FAILED')

    const user = await this._usersService.findById(Number(payload.sub))
    if (!user?.isActive) throw new ApiException('ACCOUNT_DEACTIVATED')
    const linked = await this._usersService.linkGoogle(user.id, profile)
    if (!linked) throw new ApiException('GOOGLE_ACCOUNT_CONFLICT')
    return linked
  }

  /**
   * Unlinks the signed-in user's Google account, so they sign in with their password only.
   * Unlinking an account that isn't linked is fine.
   *
   * @param userId The signed-in user.
   * @returns The user, unlinked.
   * @throws ApiException `PASSWORD_NOT_SET` (401) for an account without a password, which couldn't
   * sign in anymore: it chooses one first, with "Forgot password".
   */
  async unlinkGoogle(userId: number): Promise<User> {
    if (!(await this._usersService.hasPassword(userId))) throw new ApiException('PASSWORD_NOT_SET', 'Choose a password with "Forgot password" before unlinking Google, or you could no longer sign in.')
    return (await this._usersService.unlinkGoogle(userId))!
  }

  /** #endregion */

  /** #region Profile */

  /**
   * The signed-in user's profile, read from the database.
   * Every field, where the access token carries only the id, the session, the role and the abilities.
   *
   * @param userId The signed-in user.
   * @returns The user, up to date.
   * @throws ApiException `UNAUTHORIZED` (401) if the user was deleted since the token was given.
   * @throws ApiException `ACCOUNT_DEACTIVATED` (403) for a deactivated account.
   */
  async profile(userId: number): Promise<User> {
    const user = await this._usersService.findById(userId)
    if (!user) throw new ApiException('UNAUTHORIZED')
    if (!user.isActive) throw new ApiException('ACCOUNT_DEACTIVATED')
    return user
  }

  /** #endregion */

  /** #region Tokens */

  /**
   * Checks that a user whose identity is proven may get tokens.
   *
   * @param user The user, read from the database.
   * @throws ApiException `ACCOUNT_DEACTIVATED` (403) for a deactivated account.
   * @throws ApiException `EMAIL_NOT_VERIFIED` (403) while the email address isn't verified.
   */
  private _assertCanSignIn(user: User): void {
    if (!user.isActive) throw new ApiException('ACCOUNT_DEACTIVATED')
    if (!user.emailVerifiedAt) throw new ApiException('EMAIL_NOT_VERIFIED')
  }

  /**
   * Gives a session a new pair of tokens, and stores the refresh token.
   * - Access token: signed with `AUTH_JWT_SECRET`, lives `AUTH_ACCESS_TTL`, carries the user's id,
   *   session, role and abilities ({@link AccessTokenPayload}).
   * - Refresh token: lives `AUTH_REFRESH_TTL` (see {@link AuthService#_issueRefreshToken}).
   *
   * @param user The user to sign in.
   * @param sessionId The session the tokens belong to.
   * @param client Where the request comes from, recorded on the session.
   * @returns The access token and the refresh token.
   */
  private async _generateTokens(user: User, sessionId: number, client: ClientInfo): Promise<AuthTokens> {
    const accessPayload: AccessTokenPayload = { sub: String(user.id), sid: sessionId, role: user.role, abilities: user.abilities, purpose: 'access' }
    const accessToken = this._jwtService.sign(accessPayload)
    const refreshToken = await this._issueRefreshToken(user, sessionId, this._configService.get('AUTH_REFRESH_TTL', { infer: true }), client)
    return { accessToken, refreshToken }
  }

  /**
   * Signs a refresh token for a session and stores it; the session then lasts as long as the token.
   * Signed with `AUTH_JWT_REFRESH_SECRET`, it carries only the id ({@link RefreshTokenPayload}), and
   * a unique id (`jti`), so two sign-ins in the same second still give two different tokens.
   *
   * @param user The user it signs in.
   * @param sessionId The session it belongs to.
   * @param expiresIn How long it lives, in seconds.
   * @param client Where the request comes from, recorded on the session.
   * @returns The refresh token.
   */
  private async _issueRefreshToken(user: User, sessionId: number, expiresIn: number, client: ClientInfo): Promise<string> {
    const payload: RefreshTokenPayload = { sub: String(user.id), purpose: 'refresh' }
    const refreshToken = this._jwtService.sign(payload, { secret: this._configService.get('AUTH_JWT_REFRESH_SECRET', { infer: true }), expiresIn, jwtid: randomUUID() })

    const { exp } = this._jwtService.decode<{ exp: number }>(refreshToken)
    await this._usersService.addToken(user.id, sessionId, refreshToken, new Date(exp * 1000), client)
    return refreshToken
  }

  /** #endregion */

  /** #region Helpers */

  /**
   * Builds and sends an email in the background: meant to be called with `void`, so it never throws.
   * A failure is logged; the user can ask again once the cooldown is over.
   *
   * @param user Who the email is for, to name them in the log.
   * @param kind What the email is, for the log (e.g. `verification`).
   * @param build Builds the email, or gives nothing when it shouldn't be sent (e.g. within the cooldown).
   */
  private async _sendSafely(user: User, kind: string, build: () => Promise<MailMessage | undefined>): Promise<void> {
    try {
      const mail = await build()
      if (mail) await this._mailService.send(mail)
    } catch (error) {
      this._logger.error(`Couldn't send the ${kind} email to user ${user.id}`, error instanceof Error ? error.stack : error)
    }
  }

  /** #endregion */
}
