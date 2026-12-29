import { describe, expect, it } from 'bun:test'

import { SafeHtml, accountDeletedMail, bookingMail, bookingsToConfirmMail, emailVerificationPage, escapeHtml, formatDuration, html, passwordChangedMail, passwordResetMail, passwordSetupMail, verificationMail, verificationReminderMail } from '@bookie/kit'

describe('Templates (@bookie/kit)', () => {
  describe('html', () => {
    it('escapes every value put in it', () => {
      const name = `<script>alert("hi")</script> & 'co'`
      expect(html`<p>${name}</p>`.value).toBe(`<p>${escapeHtml(name)}</p>`)
      expect(html`<p>${name}</p>`.value).not.toContain('<script>')
    })

    it('inserts nested templates as they are, and joins lists', () => {
      const items = ['a', '<b>'].map((item) => html`<li>${item}</li>`)
      expect(html`<ul>${items}</ul>`.value).toBe('<ul><li>a</li><li>&#60;b&#62;</li></ul>')
      expect(html`${new SafeHtml('<br>')}`.value).toBe('<br>')
    })

    it('prints nothing for null, undefined and false, and prints 0', () => {
      expect(html`[${null}${undefined}${false}${0}]`.value).toBe('[0]')
    })
  })

  describe('formatDuration', () => {
    it('writes the largest unit that divides the duration evenly', () => {
      expect(formatDuration(86_400)).toBe('1 day')
      expect(formatDuration(172_800)).toBe('2 days')
      expect(formatDuration(3_600)).toBe('1 hour')
      expect(formatDuration(5_400)).toBe('90 minutes')
      expect(formatDuration(60)).toBe('1 minute')
      expect(formatDuration(1)).toBe('1 second')
      expect(formatDuration(61)).toBe('61 seconds')
    })
  })

  describe('verificationMail', () => {
    const mail = verificationMail({ email: 'ada@example.com', firstName: '<b>Ada</b>' }, { link: 'http://localhost:4000/auth/verify-email?token=a&b', validFor: 86_400, supportEmail: 'support@bookie.tn' })

    it('writes to the user, with the link in both bodies', () => {
      expect(mail).toMatchObject({ to: 'ada@example.com', subject: 'Verify your email address' })
      expect(mail.text).toContain('http://localhost:4000/auth/verify-email?token=a&b')
      expect(mail.text).toContain('works for 1 day.')
      expect(mail.html).toContain('href="http://localhost:4000/auth/verify-email?token=a&#38;b"')
    })

    it('escapes the name in the HTML, and keeps it as typed in the text', () => {
      expect(mail.html).toContain('Hi &#60;b&#62;Ada&#60;/b&#62;,')
      expect(mail.html).not.toContain('<b>Ada')
      expect(mail.text).toStartWith('Hi <b>Ada</b>,')
    })

    it('writes how long the link works, even under an hour', () => {
      expect(verificationMail({ email: 'a@b.co', firstName: 'A' }, { link: 'http://x', validFor: 3_600 }).text).toContain('works for 1 hour.')
      expect(verificationMail({ email: 'a@b.co', firstName: 'A' }, { link: 'http://x', validFor: 900 }).text).toContain('works for 15 minutes.')
    })

    it('shows the support address at the bottom, only when there is one', () => {
      expect(mail.text).toEndWith('Questions? Write to support@bookie.tn')
      expect(mail.html).toContain('<a href="mailto:support@bookie.tn"')

      const withoutSupport = verificationMail({ email: 'a@b.co', firstName: 'A' }, { link: 'http://x', validFor: 3_600, supportEmail: '' })
      expect(withoutSupport.text).not.toContain('Questions?')
      expect(withoutSupport.html).not.toContain('mailto:')
    })
  })

  describe('verificationReminderMail', () => {
    it('sends a new link, and says why', () => {
      const mail = verificationReminderMail({ email: 'ada@example.com', firstName: 'Ada' }, { link: 'http://localhost:4000/auth/verify-email?token=t', validFor: 86_400 })
      expect(mail).toMatchObject({ to: 'ada@example.com', subject: 'Reminder: verify your email address' })
      expect(mail.text).toContain('http://localhost:4000/auth/verify-email?token=t')
      expect(mail.text).toContain('deleted soon')
    })
  })

  describe('bookingMail', () => {
    it("says what happened, in the business's time zone, with names escaped", () => {
      const booking = { id: 1, status: 'pending' as const, startsAt: '2030-01-07T13:00:00.000Z', endsAt: '2030-01-07T14:00:00.000Z', confirmedAt: null, business: { id: 1, name: 'Salon <Y>', phone: null, address: null, timezone: 'Africa/Tunis' }, service: { id: 1, name: 'Haircut' }, staff: { id: 1, firstName: 'Grace', lastName: 'Hopper' }, resource: null, guests: null, price: 25_000, currency: 'TND' as const, isOutsideHours: false, note: null, changeNotice: 2, cancelledBy: null, cancelReason: null, customer: { id: 1, firstName: 'Ada', lastName: 'Lovelace', phone: null }, createdAt: '2030-01-02T10:00:00.000Z' }
      const mails = (['received', 'confirmed', 'moved', 'cancelled', 'unconfirmed'] as const).map((kind) => bookingMail({ email: 'ada@example.com', firstName: 'Ada' }, kind, booking, { link: 'http://localhost:3000' }))
      const text = (data: object) => bookingMail({ email: 'ada@example.com', firstName: 'Ada' }, 'confirmed', { ...booking, ...data }, { link: 'http://localhost:3000' }).text
      expect(text({})).toContain('Haircut at Salon <Y>, with Grace Hopper, on Monday, 7 January 2030 at 14:00.')
      expect(text({ staff: null })).toContain('Haircut at Salon <Y>, on Monday')
      expect(text({ staff: null, resource: { id: 1, name: 'T1', type: 'Table' }, guests: 4 })).toContain('Haircut at Salon <Y>, for 4 guests, on Monday')
      expect(mails.map(({ subject }) => subject)).toEqual(['Booking received: Salon <Y>', 'Booking confirmed: Salon <Y>', 'Booking changed: Salon <Y>', 'Booking cancelled: Salon <Y>', 'Booking not confirmed yet: Salon <Y>'])
      for (const { text, html } of mails) {
        expect(text).toMatch(/Haircut at Salon <Y>, with Grace Hopper, on Monday,? 7 January 2030 at 14:00\./)
        expect(html).not.toContain('<Y>')
      }
      expect(mails[0]!.text).toContain('move or cancel it in Bookie up to 2 hours before')
      expect(bookingMail({ email: 'ada@example.com', firstName: 'Ada' }, 'received', { ...booking, createdAt: '2030-01-07T11:30:00.000Z' }, { link: 'http://localhost:3000' }).text).toContain('cancel it in Bookie for 10 minutes after booking it')
      expect(mails[0]!.text).toContain("Salon <Y> has to confirm it: we'll email you when they do.")
      expect(text({ changeNotice: 48 })).toContain('move or cancel it in Bookie up to 2 days before')
      expect(text({ changeNotice: 168 })).toContain('cancel it in Bookie for 10 minutes after booking it')

      const other = (kind: 'cancelled' | 'reminder', data: object) => bookingMail({ email: 'ada@example.com', firstName: 'Ada' }, kind, { ...booking, ...data }, { link: 'http://localhost:3000' })
      expect(other('cancelled', { cancelReason: '<Ill>' }).text).toContain('Their reason: <Ill>')
      expect(other('cancelled', { cancelReason: '<Ill>' }).html).not.toContain('<Ill>')
      const nextDay = other('reminder', { business: { ...booking.business, phone: '+21671123456', address: '12 rue A' } })
      expect(nextDay.subject).toBe('Booking reminder: Salon <Y>')
      expect(nextDay.text).toContain('Address: 12 rue A.')
      expect(nextDay.text).toContain('up to 2 hours before it starts. Later, contact the business: +21671123456.')

      const reminder = bookingsToConfirmMail({ email: 'owner@example.com', firstName: 'Bob' }, Array.from({ length: 22 }, () => booking), { link: 'http://localhost:3000' })
      expect(reminder).toMatchObject({ to: 'owner@example.com', subject: '22 bookings to confirm: Salon <Y>' })
      expect(reminder.text.match(/- Haircut for Ada Lovelace, on Monday,? 7 January 2030 at 14:00/g)).toHaveLength(20)
      expect(reminder.text).toContain('- And 2 more')
      expect(reminder.html).toContain('<li>And 2 more</li>')
      expect(reminder.html).not.toContain('<Y>')
    })
  })

  describe('passwordResetMail', () => {
    it('writes to the user, with the link, its validity and the support address', () => {
      const mail = passwordResetMail({ email: 'ada@example.com', firstName: 'Ada' }, { link: 'http://localhost:3000/reset-password?token=t', validFor: 3_600, supportEmail: 'support@bookie.tn' })
      expect(mail).toMatchObject({ to: 'ada@example.com', subject: 'Reset your password' })
      expect(mail.text).toContain('http://localhost:3000/reset-password?token=t')
      expect(mail.text).toContain('works for 1 hour. The link works once.')
      expect(mail.html).toContain('>Choose a new password</a>')
      expect(mail.html).toContain('mailto:support@bookie.tn')
    })
  })

  describe('passwordSetupMail', () => {
    it('asks a Google account to choose a first password, with the same link', () => {
      const mail = passwordSetupMail({ email: 'ada@example.com', firstName: 'Ada' }, { link: 'http://localhost:3000/reset-password?token=t', validFor: 3_600 })
      expect(mail).toMatchObject({ to: 'ada@example.com', subject: 'Set your password' })
      expect(mail.text).toContain('http://localhost:3000/reset-password?token=t')
      expect(mail.text).toContain('you still sign in with Google')
    })
  })

  describe('passwordChangedMail', () => {
    it("links to the forgot-password page, with no expiry since the link doesn't expire", () => {
      const mail = passwordChangedMail({ email: 'ada@example.com', firstName: 'Ada' }, { link: 'http://localhost:3000/forgot-password' })
      expect(mail.subject).toBe('Your password was changed')
      expect(mail.text).toContain('http://localhost:3000/forgot-password')
      expect(mail.text).not.toContain('works for')
    })
  })

  describe('accountDeletedMail', () => {
    it('tells the user, with a link to the web app that does not expire', () => {
      const mail = accountDeletedMail({ email: 'ada@example.com', firstName: 'Ada' }, { link: 'http://localhost:3000' })
      expect(mail).toMatchObject({ to: 'ada@example.com', subject: 'Your account was deleted' })
      expect(mail.text).toContain('http://localhost:3000')
      expect(mail.text).not.toContain('works for')
    })
  })

  describe('emailVerificationPage', () => {
    it('says whether the address was verified', () => {
      expect(emailVerificationPage(true, 'http://localhost:3000')).toContain('<title>Email verified · Bookie</title>')
      expect(emailVerificationPage(false, 'http://localhost:3000')).toContain('<h1 style="font-size:1.5rem">Link not valid</h1>')
      expect(emailVerificationPage(true, 'http://localhost:3000')).toStartWith('<!DOCTYPE html>')
    })

    it('links back to the web app', () => {
      expect(emailVerificationPage(true, 'http://localhost:3000')).toContain('href="http://localhost:3000"')
      expect(emailVerificationPage(false, 'http://localhost:3000')).toContain('href="http://localhost:3000"')
    })
  })
})
