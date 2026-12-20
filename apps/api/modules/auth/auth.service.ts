import { randomUUID } from 'node:crypto'

import { Injectable, Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { JwtService } from '@nestjs/jwt'

import { verificationMail } from '@bookie/kit'
import type { AccessTokenPayload, AuthResponse, AuthTokens, EmailVerificationTokenPayload, LoginDto, RefreshTokenPayload, RegisterDto, ResendVerificationDto, User } from '@bookie/kit'

import { ApiException } from '@/common/exceptions/api.exception'
import type { Env } from '@/config/env.config'
import { MailService } from '@/modules/mail/mail.service'
import { UsersService } from '@/modules/users/users.service'

/**
 * Signs users in and out, verifies their email address, and gives and swaps their tokens.
 * Accounts and stored refresh tokens are read and written through {@link UsersService}, and emails sent
 * through {@link MailService}; this service only decides who gets tokens and answers the failures with
 * an {@link ApiException}.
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
   * @param dto The email and password, already validated by `loginSchema`.
   * @returns A new pair of tokens and the user.
   * @throws ApiException `INVALID_CREDENTIALS` (401) for an unknown email or a wrong password.
   * @throws ApiException `ACCOUNT_DEACTIVATED` (403) for a deactivated account.
   * @throws ApiException `EMAIL_NOT_VERIFIED` (403) while the email address isn't verified.
   */
  async login(dto: LoginDto): Promise<AuthResponse> {
    const user = await this._usersService.checkPassword(dto.email, dto.password)
    if (!user) throw new ApiException('INVALID_CREDENTIALS')
    if (user.isActive && !user.emailVerifiedAt) void this._sendVerificationMail(user)
    this._assertCanSignIn(user)
    const tokens = await this._generateTokens(user)
    return { ...tokens, user }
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
   * `AUTH_EMAIL_VERIFICATION_COOLDOWN`. The answer is the same whatever the email, and everything after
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
   * Sends a user the verification link, unless one was sent within `AUTH_EMAIL_VERIFICATION_COOLDOWN`.
   * The link carries a token signed with `AUTH_JWT_SECRET`, valid for `AUTH_EMAIL_VERIFICATION_TTL`,
   * that only verifies this address ({@link EmailVerificationTokenPayload}).
   *
   * Meant to run in the background (`void`): it never throws. A failure is logged, and the user can ask
   * for a new link once the cooldown is over.
   *
   * @param user The user to write to.
   */
  private async _sendVerificationMail(user: User): Promise<void> {
    try {
      const cooldown = this._configService.get('AUTH_EMAIL_VERIFICATION_COOLDOWN', { infer: true })
      if (!(await this._usersService.claimVerificationEmail(user.id, cooldown))) return

      const ttl = this._configService.get('AUTH_EMAIL_VERIFICATION_TTL', { infer: true })
      const payload: EmailVerificationTokenPayload = { sub: String(user.id), email: user.email, purpose: 'email-verification' }
      const token = this._jwtService.sign(payload, { expiresIn: ttl })
      const link = `${this._configService.get('API_URL', { infer: true })}/auth/verify-email?token=${token}`
      const supportEmail = this._configService.get('MAIL_SUPPORT_EMAIL', { infer: true })

      await this._mailService.send(verificationMail(user, { link, validFor: ttl, supportEmail }))
    } catch (error) {
      this._logger.error(`Couldn't send the verification email to user ${user.id}`, error instanceof Error ? error.stack : error)
    }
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
   * The refresh token gets a unique id (`jti`), so two sign-ins in the same second still give two
   * different tokens.
   *
   * @param user The user to sign in.
   * @returns The access token and the refresh token.
   */
  private async _generateTokens(user: User): Promise<AuthTokens> {
    const accessPayload: AccessTokenPayload = { sub: String(user.id), role: user.role, abilities: user.abilities, purpose: 'access' }
    const refreshPayload: RefreshTokenPayload = { sub: String(user.id), purpose: 'refresh' }

    const accessToken = this._jwtService.sign(accessPayload)
    const refreshToken = this._jwtService.sign(refreshPayload, { secret: this._configService.get('AUTH_JWT_REFRESH_SECRET', { infer: true }), expiresIn: this._configService.get('AUTH_REFRESH_TTL', { infer: true }), jwtid: randomUUID() })

    const { exp } = this._jwtService.decode<{ exp: number }>(refreshToken)
    await this._usersService.addToken(user.id, refreshToken, new Date(exp * 1000))
    return { accessToken, refreshToken }
  }

  /** #endregion */
}
