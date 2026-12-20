import { Throttle } from '@nestjs/throttler'

/**
 * Limits a route to 5 requests a minute per IP address, instead of the default 100.
 * For routes that check a password or send an email, where each request costs or can be abused.
 *
 * @returns The `@Throttle()` decorator with that limit.
 * @example
 * @StrictThrottle()
 * @Post('login')
 * login(@Body() dto: LoginDto) {}
 */
export const StrictThrottle = () => Throttle({ default: { limit: 5, ttl: 60_000 } })
