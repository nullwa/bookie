import type { NodePgDatabase } from 'drizzle-orm/node-postgres'

import type * as schema from '@/database/schema'

/** The injected Drizzle client: `constructor(@InjectDrizzle() private readonly db: Database) {}` */
export type Database = NodePgDatabase<typeof schema>
