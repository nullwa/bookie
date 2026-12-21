import type { Ability, User, UserRole } from './user.type.ts'

/**
 * What a token is for.
 * Only an access token opens routes; a refresh token only gets new tokens; an email verification
 * token only confirms an email address; a password reset token only sets a new password, once.
 */
export type TokenPurpose = 'access' | 'refresh' | 'email-verification' | 'password-reset'

/**
 * What an access token carries (its JWT payload).
 * The user id in `sub` (a string, as JWT wants), and their role and abilities when it was given, so
 * the API checks rights without reading the database.
 *
 * @example { sub: '1', role: 'owner', abilities: ['staff:view'], purpose: 'access' }
 */
export interface AccessTokenPayload {
  sub: string
  role: UserRole
  abilities: Ability[]
  purpose: 'access'
}

/**
 * What a refresh token carries: only who it belongs to.
 * Role and abilities are read from the database when it's used, so a change of rights or a deactivation applies at the next refresh.
 *
 * @example { sub: '1', purpose: 'refresh' }
 */
export interface RefreshTokenPayload {
  sub: string
  purpose: 'refresh'
}

/**
 * What the token in an email verification link carries: who it's for, and the address it confirms.
 * A token for an address the user has since changed confirms nothing.
 *
 * @example { sub: '1', email: 'ada@example.com', purpose: 'email-verification' }
 */
export interface EmailVerificationTokenPayload {
  sub: string
  email: string
  purpose: 'email-verification'
}

/**
 * What the token in a password reset link carries: who it's for, and a stamp of their password.
 * The stamp changes with the password, so the token works once, and older links stop working too.
 *
 * @example { sub: '1', stamp: '3f2a9c0d1e4b5a67', purpose: 'password-reset' }
 */
export interface PasswordResetTokenPayload {
  sub: string
  stamp: string
  purpose: 'password-reset'
}

/**
 * The signed-in user, as the API reads it from the access token on each request.
 * No database read: role and abilities are the ones the token was given with.
 *
 * @example { id: 1, role: 'owner', abilities: ['staff:view'] }
 */
export interface AuthUser {
  id: number
  role: UserRole
  abilities: Ability[]
}

/**
 * A request the API has authenticated.
 * `user` is set on every route but public ones.
 */
export interface AuthRequest {
  user?: AuthUser
}

/**
 * A pair of tokens.
 * Send the access token on every request (`Authorization: Bearer <accessToken>`); once it expires
 * (`TOKEN_EXPIRED`), send the refresh token to `POST /auth/refresh` for a new pair.
 * A refresh token works once.
 *
 * @example { accessToken: 'eyJhbGciOi...', refreshToken: 'eyJhbGciOi...' }
 */
export interface AuthTokens {
  accessToken: string
  refreshToken: string
}

/**
 * What the API reads from the user's Google profile, at the end of Google sign-in.
 * Names fall back on what Google has: `firstName` on the full name or the address, `lastName` on `''`.
 *
 * @example { sub: '1098…', email: 'ada@gmail.com', emailVerified: true, firstName: 'Ada', lastName: 'Lovelace', avatarUrl: 'https://lh3.googleusercontent.com/…' }
 */
export interface GoogleProfile {
  sub: string
  email: string
  emailVerified: boolean
  firstName: string
  lastName: string
  avatarUrl: string | null
}

/**
 * What `POST /auth/login` and `POST /auth/refresh` return.
 * A new pair of tokens, and the signed-in user.
 *
 * @example { accessToken: 'eyJhbGciOi...', refreshToken: 'eyJhbGciOi...', user: { id: 1, email: 'ada@example.com', ... } }
 */
export interface AuthResponse extends AuthTokens {
  user: User
}
