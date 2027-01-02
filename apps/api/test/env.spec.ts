import { describe, expect, it } from 'bun:test'

import { validateEnv } from '@/config/env.config'

/**
 * The least environment the API starts with.
 */
const required = {
  DATABASE_URL: 'postgres://user:password@localhost:5432/bookie',
  AUTH_JWT_SECRET: 'a'.repeat(32),
  AUTH_JWT_REFRESH_SECRET: 'b'.repeat(32),
}

describe('Environment', () => {
  it('derives API_URL from API_PORT unless it is set', () => {
    expect(validateEnv({ ...required, API_PORT: '5000' }).API_URL).toBe('http://localhost:5000')
    expect(validateEnv({ ...required, API_URL: 'https://api.bookie.tn' }).API_URL).toBe('https://api.bookie.tn')
  })

  it('takes the path of the routes from API_URL', () => {
    expect(validateEnv(required).API_PATH).toBe('')
    expect(validateEnv({ ...required, API_URL: 'https://api.bookie.tn/' }).API_PATH).toBe('')
    expect(validateEnv({ ...required, API_URL: 'https://bookie.tn/api/' }).API_PATH).toBe('/api')
  })

  it('listens on the port of the host, if it gives one', () => {
    const env = validateEnv({ ...required, API_PORT: '5000', PORT: '8080' })
    expect(env.API_PORT).toBe(8080)
    expect(env.API_URL).toBe('http://localhost:8080')
  })

  it('drops the trailing slashes of the URLs that links are built on', () => {
    const env = validateEnv({ ...required, API_URL: 'https://api.bookie.tn/', MAIL_FRONTEND_URL: 'https://bookie.tn//' })
    expect(env.API_URL).toBe('https://api.bookie.tn')
    expect(env.MAIL_FRONTEND_URL).toBe('https://bookie.tn')
  })

  it('reads the durations as seconds', () => {
    const env = validateEnv({ ...required, AUTH_EMAIL_VERIFICATION_TTL: '30m' })
    expect(env.AUTH_EMAIL_VERIFICATION_TTL).toBe(1_800)
    expect(env.AUTH_EMAIL_COOLDOWN).toBe(60)
    expect(validateEnv({ ...required, MAIL_RESET_PASSWORD_VALIDITY: '2h' }).MAIL_RESET_PASSWORD_VALIDITY).toBe(7_200)
    expect(() => validateEnv({ ...required, MAIL_RESET_PASSWORD_VALIDITY: '1' })).toThrow(/MAIL_RESET_PASSWORD_VALIDITY/)
  })

  it('refuses to start in production without an SMTP server', () => {
    expect(() => validateEnv({ ...required, APP_ENV: 'production' })).toThrow(/MAIL_HOST/)
    expect(() => validateEnv({ ...required, APP_ENV: 'production', MAIL_HOST: 'smtp.example.com' })).not.toThrow()
  })
})
