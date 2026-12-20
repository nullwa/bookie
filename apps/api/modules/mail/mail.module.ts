import { Module } from '@nestjs/common'

import { MailService } from '@/modules/mail/mail.service'

/**
 * Sending emails.
 * Exports {@link MailService}; a feature module imports this module to send its own emails.
 */
@Module({
  providers: [MailService],
  exports: [MailService],
})
export class MailModule {}
