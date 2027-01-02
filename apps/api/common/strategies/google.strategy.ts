import { randomBytes } from 'node:crypto'

import { Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { PassportStrategy } from '@nestjs/passport'
import type { CookieOptions, Request } from 'express'
import { Strategy } from 'passport-google-oauth20'
import type { Profile } from 'passport-google-oauth20'
import type { StateStore } from 'passport-oauth2'

import { REGISTRABLE_ROLES } from '@bookie/kit'
import type { GoogleProfile, RegistrableRole } from '@bookie/kit'

import { readCookie } from '@/common/utils/cookie.util'
import type { Env } from '@/config/env.config'

/**
 * Passport's `google` strategy (OAuth 2.0 authorization code flow), run by `GoogleAuthGuard`.
 * - On `GET /auth/google` it redirects to Google, with a `state` and a PKCE challenge kept in a cookie
 *   ({@link CookieStateStore}).
 * - On `GET /auth/google/callback` it checks the `state` against the cookie, swaps the code for tokens
 *   with `GOOGLE_SECRET` and the PKCE verifier, reads the profile, and gives it as `request.user`.
 * - The same flow links a Google account from the settings, when `POST /auth/google/link` set
 *   {@link GOOGLE_LINK_COOKIE} and the browser opens `GET /auth/google?link=1`.
 * - `GET /auth/google?role=owner` asks for an owner account if the sign-in creates one
 *   ({@link googleRoleOf}).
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
      store: new CookieStateStore(googleCookie(configService.get('APP_ENV', { infer: true }) === 'production', configService.get('API_PATH', { infer: true }))) as unknown as StateStore,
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

//#region Helpers

/**
 * The cookie that keeps the `state`, the PKCE verifier and the role asked for between the redirect to
 * Google and the callback, as `<state>.<verifier>.<role>`.
 * Set with {@link googleCookie}, so it goes to the `/auth/google` routes only.
 */
export const GOOGLE_STATE_COOKIE = 'google_oauth'

/**
 * The cookie that turns the next Google sign-in into linking a Google account to the signed-in user.
 * Set by `POST /auth/google/link` with a short-lived token (`GoogleLinkTokenPayload`); any Google
 * sign-in started without `?link=1` clears it, so an abandoned link can't catch a later sign-in.
 */
export const GOOGLE_LINK_COOKIE = 'google_link'

/**
 * How long a Google sign-in or link may take, from the redirect to the callback, in seconds.
 * Both cookies expire after it, and so does the link token.
 */
export const GOOGLE_FLOW_TTL = 10 * 60

/**
 * The options of the Google sign-in cookies: `httpOnly`, scoped to the `/auth/google` routes, and gone after
 * {@link GOOGLE_FLOW_TTL}.
 * `SameSite=Lax`, so they come back with Google's redirect (a top-level navigation): the web app and
 * the API must be on the same site (e.g. `bookie.tn` and `api.bookie.tn`).
 *
 * @param secure Whether the cookie is sent over HTTPS only; `true` in production.
 * @param apiPath The path every route starts with (`API_PATH`), or an empty text.
 * @returns The options for `res.cookie()` (`maxAge` left out for `res.clearCookie()`).
 */
export const googleCookie = (secure: boolean, apiPath: string): CookieOptions => ({ httpOnly: true, secure, sameSite: 'lax', path: `${apiPath}/auth/google`, maxAge: GOOGLE_FLOW_TTL * 1000 })

/**
 * The role a Google sign-in was started with, for the account it may create.
 * Read from {@link GOOGLE_STATE_COOKIE}, which the user could edit: only a role they may pick at
 * registration counts.
 *
 * @param req The request to `GET /auth/google/callback`.
 * @returns The role, `client` unless the cookie has another of {@link REGISTRABLE_ROLES}.
 */
export const googleRoleOf = (req: Request): RegistrableRole => registrableRole(readCookie(req, GOOGLE_STATE_COOKIE)?.split('.')[2])

/**
 * Reads a role that comes from the browser.
 *
 * @param value The value to read.
 * @returns The role if it's one of {@link REGISTRABLE_ROLES}, `client` for anything else.
 */
const registrableRole = (value: unknown): RegistrableRole => REGISTRABLE_ROLES.find((role) => role === value) ?? 'client'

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
   * @param _options The options of the cookies, from {@link googleCookie}.
   */
  constructor(private readonly _options: CookieOptions) {}

  /**
   * Makes a new `state`, and sets the cookie with it, the PKCE verifier and the role in `?role=`.
   * Clears {@link GOOGLE_LINK_COOKIE} unless the sign-in was started to link an account (`?link=1`).
   *
   * @param req The request to `GET /auth/google`.
   * @param verifier The PKCE code verifier, kept for the callback.
   * @param _state A state the route passed, unused.
   * @param _meta What `passport-oauth2` knows about the request, unused.
   * @param callback Gets the `state` to send to Google.
   */
  store(req: Request, verifier: string, _state: unknown, _meta: unknown, callback: (error: Error | null, state?: string) => void): void {
    const state = randomBytes(16).toString('base64url')
    req.res!.cookie(GOOGLE_STATE_COOKIE, `${state}.${verifier}.${registrableRole(req.query.role)}`, this._options)
    if (req.query.link !== '1') req.res!.clearCookie(GOOGLE_LINK_COOKIE, { ...this._options, maxAge: undefined })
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
    req.res!.clearCookie(GOOGLE_STATE_COOKIE, { ...this._options, maxAge: undefined })
    if (!state || !verifier || state !== providedState) return callback(null, false, { message: 'Unable to verify authorization request state.' })
    callback(null, verifier)
  }
}

//#endregion
