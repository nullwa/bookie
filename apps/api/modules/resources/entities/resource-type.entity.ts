import { Column, Entity, ForeignKey, Unique } from 'typeorm'

import type { ResourceType } from '@bookie/kit'

import { BaseEntity } from '@/database/entities/base.entity'
import { UserEntity } from '@/modules/users/entities/user.entity'

/**
 * A kind of resource, e.g. a table or a court, from the list the admins keep for every business.
 * Owners suggest some, which nobody can use until an admin approves them. Businesses give one to each of their resources, and to the services that book them. One in use can't be
 * deleted: the foreign keys refuse it.
 */
@Entity('resource_types')
@Unique('resource_types_name_unique', ['name'])
export class ResourceTypeEntity extends BaseEntity {
  //#region Properties

  /**
   * Its name, unique.
   */
  @Column({ type: 'varchar' })
  name: string

  /**
   * Whether businesses can use it; `false` while a suggestion waits for an admin.
   */
  @Column({ type: 'boolean', default: true })
  isApproved: boolean

  /**
   * Id of the owner who suggested it, or `null` if an admin added it or the account was deleted.
   */
  @ForeignKey(() => UserEntity, { onDelete: 'SET NULL' })
  @Column({ type: 'integer', nullable: true })
  suggestedById: number | null

  //#endregion

  //#region Serialization

  /**
   * The type as the API sends it.
   *
   * @returns A {@link ResourceType}.
   */
  to(): ResourceType {
    return { id: this.id, name: this.name, isApproved: this.isApproved, createdAt: this.createdAt.toISOString(), updatedAt: this.updatedAt.toISOString() }
  }

  //#endregion
}
