import type { Request } from 'express'

/**
 * Reads a cookie from the request's `Cookie` header, without a cookie-parsing middleware.
 *
 * @param req The request.
 * @param name The cookie's name.
 * @returns The cookie's value, decoded, or `undefined` if the request doesn't carry it.
 */
export const readCookie = (req: Request, name: string): string | undefined => {
  const pair = req.headers.cookie
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`))
  return pair === undefined ? undefined : decodeURIComponent(pair.slice(name.length + 1))
}
