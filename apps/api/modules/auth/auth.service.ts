import { randomUUID } from 'node:crypto'

import { Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { JwtService } from '@nestjs/jwt'

import type { AccessTokenPayload, AuthResponse, AuthTokens, LoginDto, RefreshTokenPayload, RegisterDto, User } from '@bookie/kit'

import { ApiException } from '@/common/exceptions/api.exception'
import type { Env } from '@/config/env.config'
import { UsersService } from '@/modules/users/users.service'

@Injectable()
export class AuthService {
  constructor(
    private readonly _usersService: UsersService,
    private readonly _jwtService: JwtService,
    private readonly _configService: ConfigService<Env, true>
  ) {}

  /** Creates a client or owner account, and signs it in: returns its tokens and the user, without its password. */
  async register(dto: RegisterDto): Promise<AuthResponse> {
    const user = await this._usersService.create(dto)
    const tokens = await this._generateTokens(user)
    return { ...tokens, user }
  }

  /**
   * Checks the email and password, then gives the user their tokens.
   * - unknown email or wrong password: 401 INVALID_CREDENTIALS, the same answer for both
   * - deactivated account: 403 ACCOUNT_DEACTIVATED, only once the password is right, so it reveals nothing
   */
  async login(dto: LoginDto): Promise<AuthResponse> {
    const user = await this._usersService.checkPassword(dto.email, dto.password)
    if (!user) throw new ApiException('INVALID_CREDENTIALS')
    if (!user.isActive) throw new ApiException('ACCOUNT_DEACTIVATED')
    const tokens = await this._generateTokens(user)
    return { ...tokens, user }
  }

  /**
   * Swaps a refresh token for a new pair. The refresh token works once: it's marked used here, and a
   * second use gets 401 UNAUTHORIZED and signs the user out of every device (a reused token means a
   * stolen one). The user is read again, so a role change applies now and a deactivated account gets
   * 403 ACCOUNT_DEACTIVATED.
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

  /** Signs out: the refresh token can no longer be used. An unknown token is ignored, so signing out twice is fine. */
  async logout(refreshToken: string): Promise<void> {
    await this._usersService.deleteToken(refreshToken)
  }

  /**
   * Signs the user out of every device: all their refresh tokens are revoked, this one's included.
   * Access tokens already given stay valid until they expire (AUTH_ACCESS_TTL).
   */
  async logoutAll(userId: number): Promise<void> {
    await this._usersService.revokeAllTokens(userId)
  }

  /**
   * The signed-in user's profile, read from the database (the access token only carries the id,
   * role and abilities). Deleted since the token was given: 401 UNAUTHORIZED; deactivated: 403 ACCOUNT_DEACTIVATED.
   */
  async profile(userId: number): Promise<User> {
    const user = await this._usersService.findById(userId)
    if (!user) throw new ApiException('UNAUTHORIZED')
    if (!user.isActive) throw new ApiException('ACCOUNT_DEACTIVATED')
    return user
  }

  /** #region Tokens */
  /**
   * An access token (AUTH_JWT_SECRET, AUTH_ACCESS_TTL) with the user's rights, and a refresh token
   * (AUTH_JWT_REFRESH_SECRET, AUTH_REFRESH_TTL) with only their id, stored as a hash until its own expiry.
   * The refresh token gets a unique id (jti), so two logins in the same second still give two different tokens.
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
