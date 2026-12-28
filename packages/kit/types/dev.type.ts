/**
 * What `POST /dev/seed` returns (development only).
 * How many fake accounts, businesses and services it created, the password the accounts share, and the
 * ones to sign in with: one of each role, and an owner on the enterprise plan.
 *
 * @example { users: 36, businesses: 4, services: 20, password: 'password123', accounts: ['admin@bookie.test', 'owner@bookie.test', ...] }
 */
export interface SeedResponse {
  users: number
  businesses: number
  services: number
  password: string
  accounts: string[]
}
