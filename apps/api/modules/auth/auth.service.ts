import { randomUUID } from 'node:crypto'

import { Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { JwtService } from '@nestjs/jwt'

import type { AccessTokenPayload, AuthResponse, AuthTokens, LoginDto, RefreshTokenPayload, RegisterDto, User } from '@bookie/kit'

import { ApiException } from '@/common/exceptions/api.exception'
import type { Env } from '@/config/env.config'
import { UsersService } from '@/modules/users/users.service'

/**
 * Signs users in and out, and gives and swaps their tokens.
 * Accounts and stored refresh tokens are read and written through {@link UsersService}; this service
 * only decides who gets tokens and answers the failures with an {@link ApiException}.
 */
@Injectable()
export class AuthService {
  constructor(
    private readonly _usersService: UsersService,
    private readonly _jwtService: JwtService,
    private readonly _configService: ConfigService<Env, true>
  ) {}

  /** #region Sign in */

  /**
   * Creates a client or owner account, and signs it in.
   *
   * @param dto The new account, already validated by `registerSchema`.
   * @returns A new pair of tokens and the user, without its password.
   * @throws QueryFailedError when the email is taken; the exception filter answers it as
   * `EMAIL_ALREADY_USED` (see {@link UsersService.create}).
   */
  async register(dto: RegisterDto): Promise<AuthResponse> {
    const user = await this._usersService.create(dto)
    const tokens = await this._generateTokens(user)
    return { ...tokens, user }
  }

  /**
   * Checks the email and password, then gives the user their tokens.
   * An unknown email and a wrong password get the same answer. A deactivated account is only told so
   * once the password is right, so the answer reveals nothing to someone who doesn't know it.
   *
   * @param dto The email and password, already validated by `loginSchema`.
   * @returns A new pair of tokens and the user.
   * @throws ApiException `INVALID_CREDENTIALS` (401) for an unknown email or a wrong password.
   * @throws ApiException `ACCOUNT_DEACTIVATED` (403) for a deactivated account.
   */
  async login(dto: LoginDto): Promise<AuthResponse> {
    const user = await this._usersService.checkPassword(dto.email, dto.password)
    if (!user) throw new ApiException('INVALID_CREDENTIALS')
    if (!user.isActive) throw new ApiException('ACCOUNT_DEACTIVATED')
    const tokens = await this._generateTokens(user)
    return { ...tokens, user }
  }

  /**
   * Swaps a refresh token for a new pair.
   * The refresh token works once: it's marked used here, and a second use signs the user out of every
   * device, since a reused token means a stolen one (see {@link UsersService.consumeToken}). The user
   * is read again, so a role change applies now.
   *
   * @param refreshToken The refresh token sign-in or the last refresh gave.
   * @returns A new pair of tokens and the user.
   * @throws ApiException `UNAUTHORIZED` (401) for a token that is invalid, expired, not a refresh
   * token, already used or signed out, or whose user was deleted.
   * @throws ApiException `ACCOUNT_DEACTIVATED` (403) for a deactivated account.
   */
  async refresh(refreshToken: string): Promise<AuthResponse> {
    const payload = await this._jwtService.verifyAsync<RefreshTokenPayload>(refreshToken, { secret: this._configService.get('AUTH_JWT_REFRESH_SECRET', { infer: true }) }).catch(() => null)
    if (payload?.purpose !== 'refresh' || !(await this._usersService.consumeToken(refreshToken))) throw new ApiException('UNAUTHORIZED')

    const user = await this._usersService.findById(Number(payload.sub))
    if (!user) throw new ApiException('UNAUTHORIZED')
    if (!user.isActive) throw new ApiException('ACCOUNT_DEACTIVATED')
    const tokens = await this._generateTokens(user)
    return { ...tokens, user }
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
