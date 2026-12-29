import { describe, expect, it } from 'bun:test'

import { closingOf, minutesOf, timeOfDay, weekdayOf, zonedInstant } from '@bookie/kit'

describe('Times and time zones', () => {
  const at = (date: string, time: string, timeZone: string) => zonedInstant(date, minutesOf(time), timeZone).toISOString()

  it('converts times of day both ways', () => {
    expect(['00:00', '09:30', '24:00'].map(minutesOf)).toEqual([0, 570, 1440])
    expect([0, 570, 1440].map(timeOfDay)).toEqual(['00:00', '09:30', '24:00'])
    expect([closingOf('09:00', '17:00'), closingOf('18:00', '24:00'), closingOf('18:00', '00:00'), closingOf('18:00', '02:00')]).toEqual([1020, 1440, 1440, 1560])
  })

  it('numbers the days from Monday to Sunday', () => {
    expect(['2030-01-07', '2030-01-12', '2030-01-13'].map(weekdayOf)).toEqual([1, 6, 7])
  })

  it('finds the instant, in winter and in summer, up to midnight', () => {
    expect(at('2030-01-07', '09:00', 'Africa/Tunis')).toBe('2030-01-07T08:00:00.000Z')
    expect(at('2030-01-07', '24:00', 'Africa/Tunis')).toBe('2030-01-07T23:00:00.000Z')
    expect(at('2030-01-07', '09:00', 'Europe/Paris')).toBe('2030-01-07T08:00:00.000Z')
    expect(at('2030-07-01', '09:00', 'Europe/Paris')).toBe('2030-07-01T07:00:00.000Z')
    expect(at('2030-01-07', '09:00', 'Asia/Kolkata')).toBe('2030-01-07T03:30:00.000Z')
  })

  it('handles the days the clocks change', () => {
    // Forward: 02:30 is skipped, and moves to 03:30.
    expect(['01:30', '02:30', '03:30'].map((time) => at('2030-03-31', time, 'Europe/Paris'))).toEqual(['2030-03-31T00:30:00.000Z', '2030-03-31T01:30:00.000Z', '2030-03-31T01:30:00.000Z'])
    expect(['01:30', '02:30', '03:30'].map((time) => at('2030-03-10', time, 'America/New_York'))).toEqual(['2030-03-10T06:30:00.000Z', '2030-03-10T07:30:00.000Z', '2030-03-10T07:30:00.000Z'])
    // Back: 02:30 (01:30 in New York) comes twice, and is the first one.
    expect(['02:30', '03:30'].map((time) => at('2030-10-27', time, 'Europe/Paris'))).toEqual(['2030-10-27T00:30:00.000Z', '2030-10-27T02:30:00.000Z'])
    expect(['01:30', '02:30'].map((time) => at('2030-11-03', time, 'America/New_York'))).toEqual(['2030-11-03T05:30:00.000Z', '2030-11-03T07:30:00.000Z'])
  })
})
