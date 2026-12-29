import { SetMetadata, applyDecorators } from '@nestjs/common'
import { ApiBearerAuth } from '@nestjs/swagger'

import { Public } from '@/common/decorators/public.decorator'

/**
 * Metadata key under which {@link OptionalAuth} marks a route, read by `AuthJwtGuard`.
 */
export const IS_AUTH_OPTIONAL_KEY = 'isAuthOptional'

/**
 * Opens a route to anyone, as {@link Public | @Public()}, but still tells who is signed in.
 * Without an access token, `@CurrentUser()` is `undefined`. With one, it is checked as on any other route: an
 * expired one answers `TOKEN_EXPIRED`, so the web app refreshes it. The API docs show both ways.
 *
 * @example
 * @OptionalAuth()
 * @Get()
 * find(@CurrentUser() me?: AuthUser) {}
 */
export const OptionalAuth = () => applyDecorators(SetMetadata(IS_AUTH_OPTIONAL_KEY, true), ApiBearerAuth(), Public())
