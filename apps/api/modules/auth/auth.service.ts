import { randomUUID } from 'node:crypto'

import { Injectable, Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { JwtService } from '@nestjs/jwt'

import { passwordChangedMail, passwordResetMail, passwordSetupMail, verificationMail } from '@bookie/kit'
import type {
  AccessTokenPayload,
  AuthResponse,
  AuthTokens,
  ChangePasswordDto,
  EmailVerificationTokenPayload,
  ForgotPasswordDto,
  GoogleProfile,
  LoginDto,
  MailMessage,
  PasswordResetTokenPayload,
  RefreshTokenPayload,
  RegisterDto,
  ResendVerificationDto,
  ResetPasswordDto,
  User,
} from '@bookie/kit'

import { ApiException } from '@/common/exceptions/api.exception'
import type { Env } from '@/config/env.config'
import { MailService } from '@/modules/mail/mail.service'
import { UsersService } from '@/modules/users/users.service'

/**
 * Signs users in (with a password or Google) and out, verifies their email address, changes and resets
 * passwords, and gives and swaps their tokens.
 * Accounts and stored refresh tokens are read and written through {@link UsersService}, emails sent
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
   * @returns A new pair of tokens and the user.
   * @throws ApiException `INVALID_CREDENTIALS` (401) for an unknown email or a wrong password.
   * @throws ApiException `PASSWORD_NOT_SET` (401) for an active account without a password.
   * @throws ApiException `ACCOUNT_DEACTIVATED` (403) for a deactivated account.
   * @throws ApiException `EMAIL_NOT_VERIFIED` (403) while the email address isn't verified.
   */
  async login(dto: LoginDto): Promise<AuthResponse> {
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
    const tokens = await this._generateTokens(user)
    return { ...tokens, user }
  }

  /**
   * Signs in the user Google vouched for, creating or linking the account if needed.
   * The account is found by Google id, then by email, which links it; or a verified `client` account
   * is created (see {@link UsersService#signInWithGoogle}). Google must have verified the address.
   *
   * The sign-in ends with a browser redirect, not a JSON answer, so the web app gets a refresh token
   * that lives {@link GOOGLE_HANDOFF_TTL} seconds and swaps it at `POST /auth/refresh` for a normal pair.
   * Like every refresh token it works once, so a copy left in the browser's history is worthless.
   *
   * @param profile What Google's profile says, from `GoogleStrategy`.
   * @returns The short-lived refresh token to hand to the web app.
   * @throws ApiException `GOOGLE_SIGN_IN_FAILED` (401) for an address Google hasn't verified.
   * @throws ApiException `GOOGLE_ACCOUNT_CONFLICT` (409) for an email already linked to another
   * Google account.
   * @throws ApiException `ACCOUNT_DEACTIVATED` (403) for a deactivated account.
   */
  async googleSignIn(profile: GoogleProfile): Promise<string> {
    if (!profile.emailVerified) throw new ApiException('GOOGLE_SIGN_IN_FAILED', "Your Google account's email address isn't verified.")

    const user = await this._usersService.signInWithGoogle(profile)
    if (!user) throw new ApiException('GOOGLE_ACCOUNT_CONFLICT')
    this._assertCanSignIn(user)
    return this._issueRefreshToken(user, 120)
  }

  /**
   * Swaps a refresh token for a new pair.
   * The refresh token works once: it's marked used here, and a second use signs the user out of every
   * device, since a reused token means a stolen one (see {@link UsersService#consumeToken}). The user
   * is read again, so a role change applies now.
   *
   * @param refreshToken The refresh token sign-in or the last refresh gave.
   * @returns A new pair of tokens and the user.
   * @throws ApiException `UNAUTHORIZED` (401) for a token that is invalid, expired, not a refresh
   * token, already used or signed out, or whose user was deleted.
   * @throws ApiException `ACCOUNT_DEACTIVATED` (403) for a deactivated account.
   * @throws ApiException `EMAIL_NOT_VERIFIED` (403) if the email address is no longer verified.
   */
  async refresh(refreshToken: string): Promise<AuthResponse> {
    const payload = await this._jwtService.verifyAsync<RefreshTokenPayload>(refreshToken, { secret: this._configService.get('AUTH_JWT_REFRESH_SECRET', { infer: true }) }).catch(() => null)
    if (payload?.purpose !== 'refresh' || !(await this._usersService.consumeToken(refreshToken))) throw new ApiException('UNAUTHORIZED')

    const user = await this._usersService.findById(Number(payload.sub))
    if (!user) throw new ApiException('UNAUTHORIZED')
    this._assertCanSignIn(user)
    const tokens = await this._generateTokens(user)
    return { ...tokens, user }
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
   * Every refresh token is revoked, so the other devices are signed out; this one gets a new pair of
   * tokens. The user is emailed about it, in the background ({@link AuthService#_sendPasswordChangedMail}).
   *
   * @param userId The signed-in user.
   * @param dto The current and the new password, already validated by `changePasswordSchema`.
   * @returns The user and a new pair of tokens for this device.
   * @throws ApiException `UNAUTHORIZED` (401) if the user was deleted since the token was given.
   * @throws ApiException `ACCOUNT_DEACTIVATED` (403) for a deactivated account.
   * @throws ApiException `WRONG_PASSWORD` (400) if the current password is wrong.
   * @throws ApiException `PASSWORD_NOT_SET` (401) for an account that signs in with Google only: it
   * chooses a first password with a reset link (`POST /auth/forgot-password`).
   */
  async changePassword(userId: number, dto: ChangePasswordDto): Promise<AuthResponse> {
    await this.profile(userId)
    const user = await this._usersService.changePassword(userId, dto.currentPassword, dto.password)
    if (!user) {
      if (await this._usersService.hasPassword(userId)) throw new ApiException('WRONG_PASSWORD')
      throw new ApiException('PASSWORD_NOT_SET', 'This account signs in with Google: choose a first password with "Forgot password".')
    }

    await this._usersService.revokeAllTokens(user.id)
    void this._sendPasswordChangedMail(user)
    return { user, ...(await this._generateTokens(user)) }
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
    await this._usersService.revokeAllTokens(user.id)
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
   * Signs out on one device: the refresh token can no longer be used.
   * An unknown token is ignored, so signing out twice is fine. The access token stays valid until it
   * expires (`AUTH_ACCESS_TTL`).
   *
   * @param refreshToken The refresh token to revoke.
   */
  async logout(refreshToken: string): Promise<void> {
    await this._usersService.deleteToken(refreshToken)
  }

  /**
   * Signs the user out of every device: all their refresh tokens are revoked, this one's included.
   * Access tokens already given stay valid until they expire (`AUTH_ACCESS_TTL`).
   *
   * @param userId The signed-in user.
   */
  async logoutAll(userId: number): Promise<void> {
    await this._usersService.revokeAllTokens(userId)
  }

  /** #endregion */

  /** #region Profile */

  /**
   * The signed-in user's profile, read from the database.
   * The access token only carries the id, role and abilities, as they were when it was given.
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
   * Gives the user a new pair of tokens, and stores the refresh token.
   * - Access token: signed with `AUTH_JWT_SECRET`, lives `AUTH_ACCESS_TTL`, carries the user's id,
   *   role and abilities ({@link AccessTokenPayload}).
   * - Refresh token: signed with `AUTH_JWT_REFRESH_SECRET`, lives `AUTH_REFRESH_TTL`, carries only the
   *   id ({@link RefreshTokenPayload}). Stored as a hash until it expires.
   *
   * @param user The user to sign in.
   * @returns The access token and the refresh token.
   */
  private async _generateTokens(user: User): Promise<AuthTokens> {
    const accessPayload: AccessTokenPayload = { sub: String(user.id), role: user.role, abilities: user.abilities, purpose: 'access' }
    const accessToken = this._jwtService.sign(accessPayload)
    const refreshToken = await this._issueRefreshToken(user, this._configService.get('AUTH_REFRESH_TTL', { infer: true }))
    return { accessToken, refreshToken }
  }

  /**
   * Signs a refresh token and stores it.
   * Signed with `AUTH_JWT_REFRESH_SECRET`, it carries only the id ({@link RefreshTokenPayload}), and
   * a unique id (`jti`), so two sign-ins in the same second still give two different tokens.
   *
   * @param user The user it signs in.
   * @param expiresIn How long it lives, in seconds.
   * @returns The refresh token.
   */
  private async _issueRefreshToken(user: User, expiresIn: number): Promise<string> {
    const payload: RefreshTokenPayload = { sub: String(user.id), purpose: 'refresh' }
    const refreshToken = this._jwtService.sign(payload, { secret: this._configService.get('AUTH_JWT_REFRESH_SECRET', { infer: true }), expiresIn, jwtid: randomUUID() })

    const { exp } = this._jwtService.decode<{ exp: number }>(refreshToken)
    await this._usersService.addToken(user.id, refreshToken, new Date(exp * 1000))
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
