import { describe, expect, it } from 'bun:test'

import { SafeHtml, emailVerificationPage, escapeHtml, html, verificationMail } from '@bookie/kit'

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

  describe('verificationMail', () => {
    const mail = verificationMail({ email: 'ada@example.com', firstName: '<b>Ada</b>' }, 'http://localhost:4000/auth/verify-email?token=a&b', 24)

    it('writes to the user, with the link in both bodies', () => {
      expect(mail).toMatchObject({ to: 'ada@example.com', subject: 'Verify your email address' })
      expect(mail.text).toContain('http://localhost:4000/auth/verify-email?token=a&b')
      expect(mail.text).toContain('24 hours')
      expect(mail.html).toContain('href="http://localhost:4000/auth/verify-email?token=a&#38;b"')
    })

    it('escapes the name in the HTML, and keeps it as typed in the text', () => {
      expect(mail.html).toContain('Hi &#60;b&#62;Ada&#60;/b&#62;,')
      expect(mail.html).not.toContain('<b>Ada')
      expect(mail.text).toStartWith('Hi <b>Ada</b>,')
    })

    it('says "1 hour", not "1 hours"', () => {
      expect(verificationMail({ email: 'a@b.co', firstName: 'A' }, 'http://x', 1).text).toContain('works for 1 hour.')
    })
  })

  describe('emailVerificationPage', () => {
    it('says whether the address was verified', () => {
      expect(emailVerificationPage(true)).toContain('<title>Email verified · Bookie</title>')
      expect(emailVerificationPage(false)).toContain('<h1 style="font-size:1.5rem">Link not valid</h1>')
      expect(emailVerificationPage(true)).toStartWith('<!DOCTYPE html>')
    })
  })
})
