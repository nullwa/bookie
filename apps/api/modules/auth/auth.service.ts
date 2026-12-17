import { randomUUID } from 'node:crypto'

import { Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { JwtService } from '@nestjs/jwt'

import type { AuthTokens, LoginDto, LoginResponse, RegisterDto, User } from '@bookie/kit'

import { ApiException } from '@/common/exceptions/api.exception'
import type { TokenPayload } from '@/common/strategies/auth-jwt.strategy'
import type { Env } from '@/config/env.config'
import { UsersService } from '@/modules/users/users.service'

@Injectable()
export class AuthService {
  constructor(
    private readonly users: UsersService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService<Env, true>
  ) {}

  /** Creates a client or owner account and returns it, without its password. Tokens come with login. */
  register(dto: RegisterDto): Promise<User> {
    return this.users.create(dto)
  }

  /**
   * Checks the email and password, then gives the user their tokens.
   * - unknown email or wrong password: 401 INVALID_CREDENTIALS, the same answer for both
   * - deactivated account: 403 FORBIDDEN, only once the password is right, so it reveals nothing
   */
  async login(dto: LoginDto): Promise<LoginResponse> {
    const user = await this.users.checkPassword(dto.email, dto.password)
    if (!user) throw new ApiException('INVALID_CREDENTIALS')
    if (!user.isActive) throw new ApiException('FORBIDDEN', 'This account has been deactivated.')
    return { ...(await this.generateTokens(user)), user }
  }

  /**
   * The signed-in user's profile, read from the database (the access token only carries the id,
   * role and abilities). A token whose account was deleted or deactivated since: 401 UNAUTHORIZED.
   */
  async profile(userId: number): Promise<User> {
    const user = await this.users.findById(userId)
    if (!user?.isActive) throw new ApiException('UNAUTHORIZED')
    return user
  }

  /**
   * An access token (AUTH_JWT_SECRET, AUTH_ACCESS_TTL) and a refresh token (AUTH_JWT_REFRESH_SECRET,
   * AUTH_REFRESH_TTL), stored as a hash. The refresh token gets a unique id (jti), so two logins in
   * the same second still give two different tokens.
   */
  private async generateTokens(user: User): Promise<AuthTokens> {
    const payload = (purpose: TokenPayload['purpose']): TokenPayload => ({
      sub: String(user.id),
      role: user.role,
      abilities: user.abilities,
      purpose,
    })
    const refreshTtl = this.config.get('AUTH_REFRESH_TTL', { infer: true })

    const [accessToken, refreshToken] = await Promise.all([
      this.jwt.signAsync(payload('access')),
      this.jwt.signAsync(payload('refresh'), {
        secret: this.config.get('AUTH_JWT_REFRESH_SECRET', { infer: true }),
        expiresIn: refreshTtl,
        jwtid: randomUUID(),
      }),
    ])
    await this.users.addToken(user.id, refreshToken, new Date(Date.now() + refreshTtl * 1000))
    return { accessToken, refreshToken }
  }
}
