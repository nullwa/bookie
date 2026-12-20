import { Injectable, Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { createTransport } from 'nodemailer'
import type { Transporter } from 'nodemailer'

import type { MailMessage } from '@bookie/kit'

import type { Env } from '@/config/env.config'

/**
 * Sends the API's emails over SMTP (`SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`).
 * Without `SMTP_HOST`, which only happens outside production, each email is written to the log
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
   * The sender of every email (`MAIL_FROM`).
   */
  private readonly _from: string

  constructor(configService: ConfigService<Env, true>) {
    const host = configService.get('SMTP_HOST', { infer: true })
    const user = configService.get('SMTP_USER', { infer: true })
    this._from = configService.get('MAIL_FROM', { infer: true })
    this._transporter =
      host ?
        createTransport({
          host,
          port: configService.get('SMTP_PORT', { infer: true }),
          secure: configService.get('SMTP_SECURE', { infer: true }),
          auth: user ? { user, pass: configService.get('SMTP_PASSWORD', { infer: true }) } : undefined,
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
