import { Module } from '@nestjs/common'
import { ConfigModule } from '@nestjs/config'

import { validateEnv } from '@/config/env.config'
import { DatabaseModule } from '@/database/database.module'

@Module({
  imports: [
    // Bun already loads the root .env (`--env-file` in package.json), so ConfigModule only validates it.
    ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true, validate: validateEnv }),
    DatabaseModule,
  ],
})
export class AppModule {}
