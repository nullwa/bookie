/**
 * What `POST /dev/seed` returns (development only).
 * How many fake accounts it created, the password they share, and one account of each role to sign
 * in with.
 *
 * @example { users: 33, password: 'password123', accounts: ['admin@bookie.test', 'owner@bookie.test', ...] }
 */
export interface SeedResponse {
  users: number
  password: string
  accounts: string[]
}
