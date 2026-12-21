import { randomBytes } from 'node:crypto'

import { Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { PassportStrategy } from '@nestjs/passport'
import type { Request } from 'express'
import { Strategy } from 'passport-google-oauth20'
import type { Profile } from 'passport-google-oauth20'
import type { StateStore } from 'passport-oauth2'

import type { GoogleProfile } from '@bookie/kit'

import type { Env } from '@/config/env.config'

/**
 * Passport's `google` strategy (OAuth 2.0 authorization code flow), run by `GoogleAuthGuard`.
 * - On `GET /auth/google` it redirects to Google, with a `state` and a PKCE challenge kept in a cookie
 *   ({@link CookieStateStore}).
 * - On `GET /auth/google/callback` it checks the `state` against the cookie, swaps the code for tokens
 *   with `GOOGLE_SECRET` and the PKCE verifier, reads the profile, and gives it as `request.user`.
 *
 * With `GOOGLE_CLIENT` empty it's built with placeholders, and `GoogleAuthGuard` keeps it from running.
 */
@Injectable()
export class GoogleStrategy extends PassportStrategy(Strategy, 'google') {
  /**
   * Configures the strategy from the environment.
   *
   * @param configService The validated environment.
   */
  constructor(configService: ConfigService<Env, true>) {
    super({
      clientID: configService.get('GOOGLE_CLIENT', { infer: true }) || 'google-sign-in-off',
      clientSecret: configService.get('GOOGLE_SECRET', { infer: true }) || 'google-sign-in-off',
      callbackURL: `${configService.get('API_URL', { infer: true })}/auth/google/callback`,
      scope: ['openid', 'email', 'profile'],
      state: true,
      pkce: true,
      store: new CookieStateStore(configService.get('APP_ENV', { infer: true }) === 'production') as unknown as StateStore,
    })
  }

  /**
   * Turns Google's profile into what the API needs to sign the user in.
   * Names fall back on what Google has: the display name or the address for the first name, `''` for
   * the last name.
   *
   * @param _accessToken Google's access token, not kept.
   * @param _refreshToken Google's refresh token, not kept.
   * @param profile The profile Google gave.
   * @returns The profile for `request.user`, or `false` if Google gave no email address.
   */
  validate(_accessToken: string, _refreshToken: string, profile: Profile): GoogleProfile | false {
    const email = profile.emails?.[0]
    if (!email?.value) return false

    const address = email.value.trim().toLowerCase()
    return {
      sub: profile.id,
      email: address,
      emailVerified: email.verified === true,
      firstName: profile.name?.givenName || profile.displayName || address.split('@')[0]!,
      lastName: profile.name?.familyName ?? '',
      avatarUrl: profile.photos?.[0]?.value ?? null,
    }
  }
}

/** #region Helpers */

/**
 * The cookie that keeps the `state` and the PKCE verifier between the redirect to Google and the
 * callback.
 * Scoped to `/auth/google`, so it goes to these two routes only.
 */
export const GOOGLE_STATE_COOKIE = 'google_oauth'

/**
 * How long a Google sign-in may take, from the redirect to the callback, in milliseconds.
 * The cookie expires after it.
 */
const GOOGLE_STATE_MAX_AGE = 10 * 60_000

/**
 * Keeps the OAuth `state` and the PKCE verifier in an `httpOnly` cookie, so no session is needed.
 * The callback is only accepted in the browser that started the sign-in, with the same `state`: a
 * link with someone else's code can't sign a victim in to the wrong account (login CSRF). The cookie
 * works once: the callback clears it.
 *
 * `passport-oauth2` calls `store` with five arguments when PKCE is on, a form its typings leave out.
 */
class CookieStateStore {
  /**
   * Creates the store.
   *
   * @param _secure Whether the cookie is sent over HTTPS only; `true` in production.
   */
  constructor(private readonly _secure: boolean) {}

  /**
   * Makes a new `state`, and sets the cookie with it and the PKCE verifier.
   *
   * @param req The request to `GET /auth/google`.
   * @param verifier The PKCE code verifier, kept for the callback.
   * @param _state A state the route passed, unused.
   * @param _meta What `passport-oauth2` knows about the request, unused.
   * @param callback Gets the `state` to send to Google.
   */
  store(req: Request, verifier: string, _state: unknown, _meta: unknown, callback: (error: Error | null, state?: string) => void): void {
    const state = randomBytes(16).toString('base64url')
    req.res!.cookie(GOOGLE_STATE_COOKIE, `${state}.${verifier}`, { httpOnly: true, secure: this._secure, sameSite: 'lax', path: '/auth/google', maxAge: GOOGLE_STATE_MAX_AGE })
    callback(null, state)
  }

  /**
   * Checks the `state` Google sent back against the cookie, then clears the cookie.
   *
   * @param req The request to `GET /auth/google/callback`.
   * @param providedState The `state` in the callback's query.
   * @param callback Gets the PKCE verifier, or `false` when the `state` doesn't match or there is no
   * cookie.
   */
  verify(req: Request, providedState: string, callback: (error: Error | null, verifier: string | false, info?: object) => void): void {
    const [state, verifier] = readCookie(req, GOOGLE_STATE_COOKIE)?.split('.') ?? []
    req.res!.clearCookie(GOOGLE_STATE_COOKIE, { path: '/auth/google' })
    if (!state || !verifier || state !== providedState) return callback(null, false, { message: 'Unable to verify authorization request state.' })
    callback(null, verifier)
  }
}

/**
 * Reads a cookie from the request's `Cookie` header.
 *
 * @param req The request.
 * @param name The cookie's name.
 * @returns The cookie's value, or `undefined` if the request doesn't carry it.
 */
const readCookie = (req: Request, name: string): string | undefined => {
  const pair = req.headers.cookie
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`))
  return pair === undefined ? undefined : decodeURIComponent(pair.slice(name.length + 1))
}

/** #endregion */
