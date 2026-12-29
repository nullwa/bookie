import { Column, DeleteDateColumn, Entity, ForeignKey, Index, JoinColumn, ManyToOne } from 'typeorm'

import type { Resource } from '@bookie/kit'

import { BaseEntity } from '@/database/entities/base.entity'
import { BusinessEntity } from '@/modules/businesses/entities/business.entity'
import { ResourceTypeEntity } from '@/modules/resources/entities/resource-type.entity'

/**
 * Something of a business that bookings take instead of someone's time: a table, a room, a court...
 * The business names it, and gives it a type from the admins' list. Its services of that type book it.
 * Deleting the business deletes its resources. One with bookings is kept once deleted, for them only
 * ({@link ResourceEntity#deletedAt}); its name is free again.
 */
@Entity('resources')
@Index('resources_business_id_name_unique', ['businessId', 'name'], { unique: true, where: 'deleted_at IS NULL' })
export class ResourceEntity extends BaseEntity {
  //#region Properties

  /**
   * Id of the business it is in.
   */
  @ForeignKey(() => BusinessEntity, { onDelete: 'CASCADE' })
  @Column({ type: 'integer' })
  businessId: number

  /**
   * Id of its type. Never changes.
   */
  @Column({ type: 'integer' })
  typeId: number

  /**
   * Its type.
   * Not loaded unless asked for; {@link ResourceEntity#to} needs it.
   */
  @ManyToOne(() => ResourceTypeEntity)
  @JoinColumn({ name: 'type_id' })
  type: ResourceTypeEntity

  /**
   * Its name or number, unique in the business.
   */
  @Column({ type: 'varchar' })
  name: string

  /**
   * How many people it is for.
   */
  @Column({ type: 'integer' })
  capacity: number

  /**
   * When it was deleted, or `null`. Only one with bookings is kept, so they still show its name.
   * TypeORM leaves it out of everything else, unless asked with `withDeleted`.
   */
  @DeleteDateColumn({ type: 'timestamptz' })
  deletedAt: Date | null

  //#endregion

  //#region Serialization

  /**
   * The resource as the API sends it.
   * Load {@link ResourceEntity#type} first.
   *
   * @returns A {@link Resource}.
   */
  to(): Resource {
    return { id: this.id, businessId: this.businessId, type: { id: this.type.id, name: this.type.name }, name: this.name, capacity: this.capacity, createdAt: this.createdAt.toISOString(), updatedAt: this.updatedAt.toISOString() }
  }

  //#endregion
}
