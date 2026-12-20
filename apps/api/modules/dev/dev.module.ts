import { Module } from '@nestjs/common'

import { DevController } from '@/modules/dev/dev.controller'

/**
 * Development tools (seeding).
 * `AppModule` loads it only outside production.
 */
@Module({
  controllers: [DevController],
})
export class DevModule {}
