import { DefaultNamingStrategy } from 'typeorm'

// avatarUrl → avatar_url; acronyms stay one word: avatarURL → avatar_url, URLPath → url_path.
const snake = (name: string) =>
  name
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1_$2')
    .toLowerCase()

/**
 * Properties stay camelCase in TypeScript (createdAt), columns are snake_case in Postgres (created_at).
 * A name given explicitly in a decorator (`@Column({ name })`) is kept as is.
 */
export class SnakeNamingStrategy extends DefaultNamingStrategy {
  override columnName(propertyName: string, customName: string | undefined, embeddedPrefixes: string[]): string {
    return customName ?? snake([...embeddedPrefixes, propertyName].join('_'))
  }

  override relationName(propertyName: string): string {
    return snake(propertyName)
  }

  override joinColumnName(relationName: string, referencedColumnName: string): string {
    return snake(`${relationName}_${referencedColumnName}`)
  }

  override joinTableName(firstTableName: string, secondTableName: string): string {
    return snake(`${firstTableName}_${secondTableName}`)
  }

  override joinTableColumnName(tableName: string, propertyName: string, columnName?: string): string {
    return snake(`${tableName}_${columnName ?? propertyName}`)
  }
}
