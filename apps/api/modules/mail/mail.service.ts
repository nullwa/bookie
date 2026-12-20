import { Injectable, Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { createTransport } from 'nodemailer'
import type { Transporter } from 'nodemailer'

import type { MailMessage } from '@bookie/kit'

import type { Env } from '@/config/env.config'

/**
 * Sends the API's emails over SMTP (`MAIL_HOST`, `MAIL_PORT`, `MAIL_USER`, `MAIL_PASS`), from
 * `MAIL_FROM_NAME <MAIL_FROM_EMAIL>`.
 * Without `MAIL_HOST`, which only happens outside production, each email is written to the log
 * instead: in development, the links in it are copied from there.
 */
@Injectable()
export class MailService {
  private readonly _logger = new Logger(MailService.name)

  /**
   * The SMTP connection, or `undefined` when emails only go to the log.
   */
  private readonly _transporter: Transporter | undefined

  /**
   * The sender of every email.
   */
  private readonly _from: { name: string; address: string }

  constructor(configService: ConfigService<Env, true>) {
    const host = configService.get('MAIL_HOST', { infer: true })
    const port = configService.get('MAIL_PORT', { infer: true })
    const user = configService.get('MAIL_USER', { infer: true })
    this._from = { name: configService.get('MAIL_FROM_NAME', { infer: true }), address: configService.get('MAIL_FROM_EMAIL', { infer: true }) }
    this._transporter =
      host ?
        createTransport({
          host,
          port,
          secure: port === 465,
          auth: user ? { user, pass: configService.get('MAIL_PASS', { infer: true }) } : undefined,
        })
      : undefined
  }

  /**
   * Sends an email, or writes it to the log when no SMTP server is set.
   *
   * @param mail The recipient, subject and both bodies.
   * @throws Error from the SMTP server when it refuses the email or can't be reached.
   */
  async send(mail: MailMessage): Promise<void> {
    if (!this._transporter) {
      this._logger.log(`Email to ${mail.to}: ${mail.subject}\n${mail.text}`)
      return
    }
    await this._transporter.sendMail({ from: this._from, ...mail })
  }
}
