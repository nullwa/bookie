import { randomUUID } from 'node:crypto'

import { Injectable, Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { JwtService } from '@nestjs/jwt'

import type {
  AccessTokenPayload,
  AuthResponse,
  AuthTokens,
  AuthUser,
  ChangePasswordDto,
  ClientInfo,
  DeleteAccountDto,
  EmailVerificationTokenPayload,
  ForgotPasswordDto,
  GoogleLinkTokenPayload,
  GoogleProfile,
  LoginDto,
  MailMessage,
  PasswordResetTokenPayload,
  RefreshTokenPayload,
  RegisterDto,
  RegistrableRole,
  ResendVerificationDto,
  ResetPasswordDto,
  Session,
  TokenPurpose,
  User,
} from '@bookie/kit'
import { STAFF_ROLES, accountDeletedMail, formatDuration, isStaffEmail, passwordChangedMail, passwordResetMail, passwordSetupMail, verificationMail, verificationReminderMail } from '@bookie/kit'

import { ApiException } from '@/common/exceptions/api.exception'
import { GOOGLE_FLOW_TTL } from '@/common/strategies/google.strategy'
import type { Env } from '@/config/env.config'
import { MailService } from '@/modules/mail/mail.service'
import { LOGIN_ATTEMPTS_WINDOW, UsersService } from '@/modules/users/users.service'

/**
 * Signs users in (with a password or Google) and out, verifies their email address, changes and resets
 * passwords, links Google accounts, lists and ends sessions, deletes accounts, and gives and swaps their tokens.
 * Accounts, sessions and stored refresh tokens are read and written through {@link UsersService},
 * emails sent through {@link MailService}; Google's side of Google sign-in is Passport's
 * (`GoogleStrategy`). This service only decides who gets tokens and answers the failures with an
 * {@link ApiException}.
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

  //#region Sign in

  /**
   * Creates a client or owner account, and emails it a verification link in the background.
   * No tokens yet: a client can sign in right away, an owner once the address is verified.
   *
   * @param dto The new account, already validated by `registerSchema`.
   * @returns The new user, without its password.
   * @throws QueryFailedError when the email is taken; the exception filter answers it as
   * `EMAIL_ALREADY_USED` (see {@link UsersService#create}).
   * @throws ApiException `PHONE_ALREADY_USED` (409) if another account holds the phone number.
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
   * doesn't know it. A client may sign in with an unverified address;
   * anyone else is refused, and gets a new verification link (within the cooldown).
   *
   * Sign-ins are counted per address, with an account or not ({@link UsersService#claimLoginAttempt}):
   * past the limit even the right password is refused, until the count expires or a reset link is used.
   *
   * An active account that signs in with Google only has no password to check: it's told so, and
   * emailed a link to choose one (within the cooldown), the same link as a password reset.
   *
   * @param dto The email and password, already validated by `loginSchema`.
   * @param client Where the sign-in comes from, kept on the new session.
   * @returns A new pair of tokens and the user.
   * @throws ApiException `TOO_MANY_REQUESTS` (429) after too many attempts on this address.
   * @throws ApiException `INVALID_CREDENTIALS` (401) for an unknown email or a wrong password.
   * @throws ApiException `PASSWORD_NOT_SET` (401) for an active account without a password.
   * @throws ApiException `ACCOUNT_DEACTIVATED` (403) for a deactivated account.
   * @throws ApiException `EMAIL_NOT_VERIFIED` (403) while the email address isn't verified, except for a client.
   */
  async login(dto: LoginDto, client: ClientInfo): Promise<AuthResponse> {
    if (!(await this._usersService.claimLoginAttempt(dto.email))) throw new ApiException('TOO_MANY_REQUESTS', `Too many sign-in attempts for this email. Try again in ${formatDuration(LOGIN_ATTEMPTS_WINDOW)}, or reset your password.`)

    const user = await this._usersService.checkPassword(dto.email, dto.password)
    if (!user) {
      const passwordless = await this._usersService.findByEmail(dto.email)
      if (passwordless?.isActive && !(await this._usersService.hasPassword(passwordless.id))) {
        void this._sendPasswordResetMail(passwordless)
        throw new ApiException('PASSWORD_NOT_SET')
      }
      throw new ApiException('INVALID_CREDENTIALS')
    }
    await this._usersService.clearLoginAttempts(user.email)
    if (user.isActive && mustVerify(user)) void this._sendVerificationMail(user)
    this._assertCanSignIn(user)
    const ttl = this._env('AUTH_REFRESH_TTL')
    const sessionId = await this._usersService.startSession(user.id, client, new Date(Date.now() + ttl * 1000))
    return { ...(await this._generateTokens(user, sessionId, client)), user }
  }

  /**
   * Swaps a refresh token for a new pair, in the same session.
   * The refresh token works once: it's marked used here, and a second use ends the session, since a
   * reused token means a stolen one (see {@link UsersService#consumeToken}). Within
   * {@link REFRESH_GRACE} of the first use it still gets a pair, for tabs that refresh together. The
   * user is read again, so a role change applies now.
   *
   * @param refreshToken The refresh token sign-in or the last refresh gave.
   * @param client Where the request comes from, recorded on the session.
   * @returns A new pair of tokens and the user.
   * @throws ApiException `UNAUTHORIZED` (401) for a token that is invalid, expired, not a refresh
   * token, already used or signed out, or whose user was deleted.
   * @throws ApiException `ACCOUNT_DEACTIVATED` (403) for a deactivated account.
   * @throws ApiException `EMAIL_NOT_VERIFIED` (403) if the email address is no longer verified, except for a client.
   */
  async refresh(refreshToken: string, client: ClientInfo): Promise<AuthResponse> {
    const payload = await this._readToken<RefreshTokenPayload>(refreshToken, 'refresh', this._env('AUTH_JWT_REFRESH_SECRET'))
    const consumed = payload ? await this._usersService.consumeToken(refreshToken, payload.handoff ? 0 : REFRESH_GRACE) : null
    if (!consumed) throw new ApiException('UNAUTHORIZED')

    const user = await this._usersService.findById(consumed.userId)
    if (!user) throw new ApiException('UNAUTHORIZED')
    this._assertCanSignIn(user)
    return { ...(await this._generateTokens(user, consumed.sessionId, client)), user }
  }

  //#endregion

  //#region Google

  /**
   * Signs in the user Google vouched for, creating or linking the account if needed.
   * The account is found by Google id, then by email, which links it; or a verified account
   * is created (see {@link UsersService#signInWithGoogle}). Google must have verified the address.
   *
   * The sign-in ends with a browser redirect, not a JSON answer, so the web app gets a refresh token
   * that lives {@link GOOGLE_HANDOFF_TTL} and swaps it at `POST /auth/refresh` for a normal pair, in the same session.
   * It works strictly once ({@link RefreshTokenPayload}), so a copy left in the browser's history is worthless.
   *
   * @param profile What Google's profile says, from `GoogleStrategy`.
   * @param client Where the sign-in comes from, kept on the new session.
   * @param role The role of a new account; an existing one keeps its own.
   * @returns The short-lived refresh token to hand to the web app.
   * @throws ApiException `GOOGLE_SIGN_IN_FAILED` (401) for an address Google hasn't verified.
   * @throws ApiException `GOOGLE_ACCOUNT_CONFLICT` (409) for an email already linked to another
   * Google account.
   * @throws ApiException `ACCOUNT_DEACTIVATED` (403) for a deactivated account.
   */
  async googleSignIn(profile: GoogleProfile, client: ClientInfo, role: RegistrableRole): Promise<string> {
    if (!profile.emailVerified) throw new ApiException('GOOGLE_SIGN_IN_FAILED', "Your Google account's email address isn't verified.")

    const user = await this._usersService.signInWithGoogle(profile, role)
    if (!user) throw new ApiException('GOOGLE_ACCOUNT_CONFLICT')
    this._assertCanSignIn(user)
    const sessionId = await this._usersService.startSession(user.id, client, new Date(Date.now() + GOOGLE_HANDOFF_TTL * 1000))
    return this._issueRefreshToken(user, sessionId, GOOGLE_HANDOFF_TTL, client, true)
  }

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
    const payload = await this._readToken<GoogleLinkTokenPayload>(linkToken, 'google-link')
    if (!payload) throw new ApiException('GOOGLE_SIGN_IN_FAILED')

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

  //#endregion

  //#region Email verification

  /**
   * Verifies an email address with the token of a verification link.
   * The token must be valid, unexpired, meant for email verification, and for the address the account
   * has now. Opening the link again is fine.
   *
   * @param token The token from the link.
   * @returns `true` if the address is verified; `false` for a token that isn't valid (any reason).
   */
  async verifyEmail(token: string): Promise<boolean> {
    const payload = await this._readToken<EmailVerificationTokenPayload>(token, 'email-verification')
    if (!payload) return false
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
   * Emails a new verification link to the clients who still haven't verified their address, once each.
   * {@link REMINDER_LEAD} before `AUTH_UNVERIFIED_TTL`, when an unused account is deleted; halfway for a
   * short one. Run every day by `AuthTasks`.
   */
  async remindUnverified(): Promise<void> {
    const ttl = this._env('AUTH_UNVERIFIED_TTL')
    for (const user of await this._usersService.findToRemind(Math.max(ttl - REMINDER_LEAD, ttl / 2))) await this._sendVerificationMail(user, verificationReminderMail)
  }

  //#endregion

  //#region Password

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
    if (!user) throw await this._passwordError(me.id, 'This account signs in with Google: choose a first password with "Forgot password".')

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
   * user reads it, and the sign-ins tried on it are forgotten, so the user can sign in at once.
   *
   * @param dto The token and the new password, already validated by `resetPasswordSchema`.
   * @throws ApiException `RESET_TOKEN_INVALID` (400) for a token that is invalid, expired, not a reset
   * token, or already used.
   */
  async resetPassword(dto: ResetPasswordDto): Promise<void> {
    const payload = await this._readToken<PasswordResetTokenPayload>(dto.token, 'password-reset')
    const user = payload ? await this._usersService.resetPassword(Number(payload.sub), payload.stamp, dto.password) : null
    if (!user) throw new ApiException('RESET_TOKEN_INVALID')
    await this._usersService.revokeAllSessions(user.id)
    await this._usersService.clearLoginAttempts(user.email)
    void this._sendPasswordChangedMail(user)
  }

  //#endregion

  //#region Sessions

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

  //#endregion

  //#region Account

  /**
   * The signed-in user's profile, read from the database.
   * Every field, where the access token carries only the id, the session, the role and the abilities.
   * `AuthJwtStrategy` has already refused a deleted or deactivated account.
   *
   * @param userId The signed-in user.
   * @returns The user, up to date.
   * @throws ApiException `UNAUTHORIZED` (401) if the user was deleted during the request.
   */
  async profile(userId: number): Promise<User> {
    const user = await this._usersService.findById(userId)
    if (!user) throw new ApiException('UNAUTHORIZED')
    return user
  }

  /**
   * Deletes the signed-in user's account for good, once their password is checked.
   * Every device is signed out at once, and the address is free to register again. The user is emailed
   * about it, in the background.
   *
   * An admin can't delete their own account, like they can't deactivate it, so the platform can't end
   * up without one. Nor can a manager or staff member: their account belongs to the business.
   *
   * @param me The signed-in user.
   * @param dto The current password, already validated by `deleteAccountSchema`.
   * @throws ApiException `FORBIDDEN` (403) for an admin, a manager or a staff member.
   * @throws ApiException `WRONG_PASSWORD` (400) if the password is wrong.
   * @throws ApiException `PASSWORD_NOT_SET` (401) for an account that signs in with Google only: it
   * chooses a first password with a reset link (`POST /auth/forgot-password`).
   * @throws ApiException `CONFLICT` (409) while they, or their businesses, have bookings to come.
   */
  async deleteAccount(me: AuthUser, dto: DeleteAccountDto): Promise<void> {
    if (me.role === 'admin') throw new ApiException('FORBIDDEN', "An admin can't delete their own account.")
    if (STAFF_ROLES.some((role) => role === me.role)) throw new ApiException('FORBIDDEN', 'This account belongs to the business you work for: ask its owner to delete it.')

    const user = await this._usersService.deleteAccount(me.id, dto.password)
    if (!user) throw await this._passwordError(me.id, 'This account signs in with Google: choose a password with "Forgot password" before deleting it.')
    void this._sendAccountDeletedMail(user)
  }

  //#endregion

  //#region Emails

  /**
   * Sends a user the verification link, unless one was sent within `AUTH_EMAIL_COOLDOWN`.
   * The link carries a token signed with `AUTH_JWT_SECRET`, valid for `AUTH_EMAIL_VERIFICATION_TTL`,
   * that only verifies this address ({@link EmailVerificationTokenPayload}). Runs in the background
   * (see {@link AuthService#_sendSafely}).
   *
   * @param user The user to write to.
   * @param mail The wording: a first link's, or a reminder's.
   */
  private _sendVerificationMail(user: User, mail = verificationMail): Promise<void> {
    return this._sendSafely(user, 'verification', async () => {
      if (!(await this._usersService.claimVerificationEmail(user.id, this._env('AUTH_EMAIL_COOLDOWN')))) return

      const validFor = this._env('AUTH_EMAIL_VERIFICATION_TTL')
      const payload: EmailVerificationTokenPayload = { sub: String(user.id), email: user.email, purpose: 'email-verification' }
      const link = `${this._env('API_URL')}/auth/verify-email?token=${this._jwtService.sign(payload, { expiresIn: validFor })}`
      return mail(user, { link, validFor, supportEmail: this._env('MAIL_SUPPORT_EMAIL') })
    })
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
      if (!(await this._usersService.claimPasswordResetEmail(user.id, this._env('AUTH_EMAIL_COOLDOWN')))) return
      const stamp = await this._usersService.passwordStampOf(user.id)
      if (stamp === null) return

      const validFor = this._env('MAIL_RESET_PASSWORD_VALIDITY')
      const payload: PasswordResetTokenPayload = { sub: String(user.id), stamp, purpose: 'password-reset' }
      const link = `${this._env('MAIL_FRONTEND_URL')}/reset-password?token=${this._jwtService.sign(payload, { expiresIn: validFor })}`
      const mail = (await this._usersService.hasPassword(user.id)) ? passwordResetMail : passwordSetupMail
      return mail(user, { link, validFor, supportEmail: this._env('MAIL_SUPPORT_EMAIL') })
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
      const link = `${this._env('MAIL_FRONTEND_URL')}/forgot-password`
      return passwordChangedMail(user, { link, supportEmail: this._env('MAIL_SUPPORT_EMAIL') })
    })
  }

  /**
   * Tells a user their account was just deleted.
   * Runs in the background (see {@link AuthService#_sendSafely}).
   *
   * @param user The user, as they were before the deletion.
   */
  private _sendAccountDeletedMail(user: User): Promise<void> {
    return this._sendSafely(user, 'account deleted', async () => accountDeletedMail(user, { link: this._env('MAIL_FRONTEND_URL'), supportEmail: this._env('MAIL_SUPPORT_EMAIL') }))
  }

  //#endregion

  //#region Tokens (collapsed)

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
    const refreshToken = await this._issueRefreshToken(user, sessionId, this._env('AUTH_REFRESH_TTL'), client)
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
   * @param handoff `true` for the one Google sign-in puts in a URL, which works strictly once.
   * @returns The refresh token.
   */
  private async _issueRefreshToken(user: User, sessionId: number, expiresIn: number, client: ClientInfo, handoff = false): Promise<string> {
    const payload: RefreshTokenPayload = { sub: String(user.id), purpose: 'refresh', ...(handoff && { handoff }) }
    const refreshToken = this._jwtService.sign(payload, { secret: this._env('AUTH_JWT_REFRESH_SECRET'), expiresIn, jwtid: randomUUID() })

    const { exp } = this._jwtService.decode<{ exp: number }>(refreshToken)
    await this._usersService.addToken(user.id, sessionId, refreshToken, new Date(exp * 1000), client)
    return refreshToken
  }

  /**
   * Reads a token the API signed, if it's valid and meant for this use.
   *
   * @param token The token.
   * @param purpose What the token must be for.
   * @param secret The secret it was signed with; `AUTH_JWT_SECRET` unless given.
   * @returns What the token carries, or `null` if it is invalid, expired or meant for something else.
   */
  private async _readToken<T extends { purpose: TokenPurpose }>(token: string, purpose: T['purpose'], secret?: string): Promise<T | null> {
    const payload = await this._jwtService.verifyAsync<T>(token, secret ? { secret } : undefined).catch(() => null)
    return payload?.purpose === purpose ? payload : null
  }

  //#endregion

  //#region Helpers (collapsed)

  /**
   * Checks that a user whose identity is proven may get tokens.
   *
   * @param user The user, read from the database.
   * @throws ApiException `ACCOUNT_DEACTIVATED` (403) for a deactivated account.
   * @throws ApiException `EMAIL_NOT_VERIFIED` (403) while the email address isn't verified, except for a client.
   */
  private _assertCanSignIn(user: User): void {
    if (!user.isActive) throw new ApiException('ACCOUNT_DEACTIVATED')
    if (mustVerify(user)) throw new ApiException('EMAIL_NOT_VERIFIED')
  }

  /**
   * Why a signed-in user's current password was refused.
   *
   * @param userId The signed-in user.
   * @param notSetMessage What to tell a user who has no password (Google only).
   * @returns The error to throw: `WRONG_PASSWORD` (400) if the account has a password,
   * `PASSWORD_NOT_SET` (401) if it has none.
   */
  private async _passwordError(userId: number, notSetMessage: string): Promise<ApiException> {
    return (await this._usersService.hasPassword(userId)) ? new ApiException('WRONG_PASSWORD') : new ApiException('PASSWORD_NOT_SET', notSetMessage)
  }

  /**
   * Builds and sends an email in the background: meant to be called with `void`, so it never throws.
   * A failure is logged; the user can ask again once the cooldown is over. Nothing is sent to a staff
   * account, whose address has no inbox: its business resets its password (`StaffService`).
   *
   * @param user Who the email is for, to name them in the log.
   * @param kind What the email is, for the log (e.g. `verification`).
   * @param build Builds the email, or gives nothing when it shouldn't be sent (e.g. within the cooldown).
   */
  private async _sendSafely(user: User, kind: string, build: () => Promise<MailMessage | undefined>): Promise<void> {
    if (isStaffEmail(user.email)) return
    try {
      const mail = await build()
      if (mail) await this._mailService.send(mail)
    } catch (error) {
      this._logger.error(`Couldn't send the ${kind} email to user ${user.id}`, error instanceof Error ? error.stack : error)
    }
  }

  /**
   * Reads a validated environment variable.
   *
   * @param key The variable's name.
   * @returns Its value, with the type `Env` gives it.
   */
  private _env<K extends keyof Env>(key: K): Env[K] {
    return this._configService.get(key, { infer: true })
  }

  //#endregion
}

//#region Constants

/**
 * How long before an unused, unverified account is deleted its client is reminded, in seconds.
 */
const REMINDER_LEAD = 2 * 24 * 60 * 60

/**
 * How long after its first use a refresh token still gets a new pair, in seconds.
 * Two tabs that refresh together, or a retry after a lost answer, send the same token twice: without it
 * they would pass for a theft. Short, since a stolen token could be swapped unnoticed meanwhile.
 */
const REFRESH_GRACE = 30

/**
 * How long the refresh token that ends a Google sign-in lives, in seconds.
 * Just enough for the web app to load and swap it, since it travels in a URL.
 */
const GOOGLE_HANDOFF_TTL = 2 * 60

//#endregion

//#region Helpers

/**
 * Whether a user must verify their email address before signing in.
 *
 * @param user The user.
 * @returns `true` for an unverified account that isn't a client's; `false` for a verified one, and for any
 * client: they may book without verifying.
 */
const mustVerify = (user: User): boolean => !user.emailVerifiedAt && user.role !== 'client'

//#endregion
