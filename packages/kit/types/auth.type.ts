import type { Ability, User, UserRole } from './user.type.ts'

/**
 * What a token is for.
 * Only an access token opens routes; a refresh token only gets new tokens; an email verification
 * token only confirms an email address; a password reset token only sets a new password, once; a
 * Google link token only links a Google account to the user who asked for it.
 */
export type TokenPurpose = 'access' | 'refresh' | 'email-verification' | 'password-reset' | 'google-link'

/**
 * What an access token carries (its JWT payload).
 * The user id in `sub` (a string, as JWT wants), the session it belongs to in `sid`, and the role and
 * abilities when it was given, for the web app. The API reads the user and the session on every
 * request, so a deactivation, a revoked session or a change of rights applies at once.
 *
 * @example { sub: '1', sid: 12, role: 'owner', abilities: ['staff:view'], purpose: 'access' }
 */
export interface AccessTokenPayload {
  sub: string
  sid: number
  role: UserRole
  abilities: Ability[]
  purpose: 'access'
}

/**
 * What a refresh token carries: only who it belongs to.
 * Its session is found from the stored token, and the role and abilities are read from the database
 * when it's used.
 *
 * `handoff` marks the short-lived one Google sign-in puts in a URL: it works strictly once, without the
 * grace period other refresh tokens get, since the URL stays in the browser's history.
 *
 * @example { sub: '1', purpose: 'refresh' }
 */
export interface RefreshTokenPayload {
  sub: string
  purpose: 'refresh'
  handoff?: true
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
 * The signed-in user, as the API reads it on each request: who the access token names, as the
 * database has them now.
 * `sessionId` is the session (device) the access token belongs to.
 *
 * @example { id: 1, sessionId: 12, role: 'owner', abilities: ['staff:view'] }
 */
export interface AuthUser {
  id: number
  sessionId: number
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
 * A refresh token works once (sent again within 30 seconds, e.g. by a second tab, it still gets a pair).
 *
 * @example { accessToken: 'eyJhbGciOi...', refreshToken: 'eyJhbGciOi...' }
 */
export interface AuthTokens {
  accessToken: string
  refreshToken: string
}

/**
 * What the cookie set by `POST /auth/google/link` carries: who asked to link a Google account.
 * Lives 10 minutes, the time to go through Google.
 *
 * @example { sub: '1', purpose: 'google-link' }
 */
export interface GoogleLinkTokenPayload {
  sub: string
  purpose: 'google-link'
}

/**
 * Where a sign-in comes from, kept on its session so the user can recognise their devices.
 * Read from the request: the `User-Agent` header and the client's IP address (behind a proxy, as
 * `API_TRUST_PROXY` allows). Either is `null` when unknown.
 *
 * @example { userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) …', ip: '196.203.12.7' }
 */
export interface ClientInfo {
  userAgent: string | null
  ip: string | null
}

/**
 * A device the user is signed in on, as `GET /auth/sessions` lists it.
 * A session starts at sign-in and lasts as long as its refresh tokens are swapped in time; `current`
 * is the one the request was made from.
 *
 * @example { id: 12, userAgent: 'Mozilla/5.0 …', ip: '196.203.12.7', createdAt: '2026-12-21T09:00:00.000Z', lastUsedAt: '2026-12-21T10:30:00.000Z', current: true }
 */
export interface Session extends ClientInfo {
  id: number
  createdAt: string
  lastUsedAt: string
  current: boolean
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
