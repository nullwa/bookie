import { DefaultNamingStrategy } from 'typeorm'

/**
 * A camelCase name in snake_case: `avatarUrl` → `avatar_url`.
 * Acronyms stay one word: `avatarURL` → `avatar_url`, `URLPath` → `url_path`.
 *
 * @param name The name to convert.
 * @returns The name in snake_case.
 */
const snake = (name: string) =>
  name
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1_$2')
    .toLowerCase()

/**
 * Properties stay camelCase in TypeScript (`createdAt`), columns are snake_case in Postgres (`created_at`).
 * A name given explicitly in a decorator (`@Column({ name })`) is kept as is.
 */
export class SnakeNamingStrategy extends DefaultNamingStrategy {
  /**
   * The column of a property.
   *
   * @param propertyName The property, e.g. `createdAt`.
   * @param customName The name given in `@Column({ name })`, if any.
   * @param embeddedPrefixes Prefixes of the embedded entities the property sits in.
   * @returns The custom name as is, else e.g. `created_at`.
   */
  override columnName(propertyName: string, customName: string | undefined, embeddedPrefixes: string[]): string {
    return customName ?? snake([...embeddedPrefixes, propertyName].join('_'))
  }

  /**
   * The name of a relation.
   *
   * @param propertyName The relation's property, e.g. `bookedBy`.
   * @returns E.g. `booked_by`.
   */
  override relationName(propertyName: string): string {
    return snake(propertyName)
  }

  /**
   * The foreign key column of a relation, when `@JoinColumn()` gives no name.
   *
   * @param relationName The relation, e.g. `user`.
   * @param referencedColumnName The column it points to, e.g. `id`.
   * @returns E.g. `user_id`.
   */
  override joinColumnName(relationName: string, referencedColumnName: string): string {
    return snake(`${relationName}_${referencedColumnName}`)
  }

  /**
   * The join table of a many-to-many relation.
   *
   * @param firstTableName The owning side's table, e.g. `services`.
   * @param secondTableName The other side's table, e.g. `staff`.
   * @returns E.g. `services_staff`.
   */
  override joinTableName(firstTableName: string, secondTableName: string): string {
    return snake(`${firstTableName}_${secondTableName}`)
  }

  /**
   * A column of a join table.
   *
   * @param tableName The table it points to, e.g. `services`.
   * @param propertyName The property on that side, e.g. `id`.
   * @param columnName The referenced column, if it has its own name.
   * @returns E.g. `services_id`.
   */
  override joinTableColumnName(tableName: string, propertyName: string, columnName?: string): string {
    return snake(`${tableName}_${columnName ?? propertyName}`)
  }
}
