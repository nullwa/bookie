import type { Ability, User, UserRole } from './user.type.ts'

/** What a token is for. Only an access token opens routes; a refresh token only gets new tokens. */
export type TokenPurpose = 'access' | 'refresh'

/**
 * What a token carries (its JWT payload): the user id in `sub` (a string, as JWT wants), their role
 * and abilities when it was given, and its purpose.
 *
 * @example { sub: '1', role: 'owner', abilities: ['staff:view'], purpose: 'access' }
 */
export interface TokenPayload {
  sub: string
  role: UserRole
  abilities: Ability[]
  purpose: TokenPurpose
}

/**
 * The signed-in user, as the API reads it from the access token on each request (no database read).
 *
 * @example { id: 1, role: 'owner', abilities: ['staff:view'] }
 */
export interface AuthUser {
  id: number
  role: UserRole
  abilities: Ability[]
}

/** A request the API has authenticated: `user` is set on every route but public ones. */
export interface AuthRequest {
  user?: AuthUser
}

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
