import { createParamDecorator } from '@nestjs/common'
import type { ExecutionContext } from '@nestjs/common'
import type { Request } from 'express'

import type { ClientInfo } from '@bookie/kit'

/**
 * Where the request comes from (`ClientInfo`): its `User-Agent` header and the client's IP address.
 * Behind a proxy, the IP is the one `API_TRUST_PROXY` lets Express read from `X-Forwarded-For`.
 * Kept on sessions, so users can recognise their devices.
 *
 * @example
 * @Post('login')
 * login(@Body() dto: LoginDto, @Client() client: ClientInfo) {}
 */
export const Client = createParamDecorator((_data: unknown, context: ExecutionContext): ClientInfo => {
  const request = context.switchToHttp().getRequest<Request>()
  return { userAgent: request.headers['user-agent'] ?? null, ip: request.ip ?? null }
})
