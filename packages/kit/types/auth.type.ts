import type { User } from './user.type.ts'

/**
 * The tokens login gives. Send the access token on every request (`Authorization: Bearer <accessToken>`);
 * the refresh token gets a new access token once that one expires (TOKEN_EXPIRED).
 *
 * @example { accessToken: 'eyJhbGciOi...', refreshToken: 'eyJhbGciOi...' }
 */
export interface AuthTokens {
  accessToken: string
  refreshToken: string
}

/**
 * What `POST /auth/login` returns: the tokens, and the signed-in user.
 *
 * @example { accessToken: 'eyJhbGciOi...', refreshToken: 'eyJhbGciOi...', user: { id: 1, email: 'ada@example.com', ... } }
 */
export interface LoginResponse extends AuthTokens {
  user: User
}
