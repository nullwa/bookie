import { Column, DeleteDateColumn, Entity, Index, JoinColumn, JoinTable, ManyToMany, ManyToOne } from 'typeorm'

import type { Currency, Service } from '@bookie/kit'

import { BaseEntity } from '@/database/entities/base.entity'
import { BusinessEntity } from '@/modules/businesses/entities/business.entity'
import { ResourceTypeEntity } from '@/modules/resources/entities/resource-type.entity'
import { StaffEntity } from '@/modules/staff/entities/staff.entity'

/**
 * Something clients can book at a business.
 * - Performed by people of that business (`services_staff`): the owner, managers or staff. One with
 *   a type of resource is performed by nobody: a booking takes one of the business's resources of that type.
 * - Deleting the business deletes its services; deleting a staff account takes them off theirs.
 * - One with bookings is kept once deleted, for them only ({@link ServiceEntity#deletedAt}).
 */
@Entity('services')
export class ServiceEntity extends BaseEntity {
  //#region Properties

  /**
   * Id of the business that offers it.
   */
  @Index('services_business_id_index')
  @Column({ type: 'integer' })
  businessId: number

  /**
   * The business that offers it.
   * Not loaded unless asked for.
   */
  @ManyToOne(() => BusinessEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'business_id' })
  business: BusinessEntity

  /**
   * Id of the type of resource a booking takes, or `null` when someone performs it. Never changes.
   */
  @Column({ type: 'integer', nullable: true })
  resourceTypeId: number | null

  /**
   * The type of resource a booking takes, or `null` when someone performs it.
   * Not loaded unless asked for; {@link ServiceEntity#to} needs it.
   */
  @ManyToOne(() => ResourceTypeEntity)
  @JoinColumn({ name: 'resource_type_id' })
  resourceType: ResourceTypeEntity | null

  /**
   * The name clients see.
   */
  @Column({ type: 'varchar' })
  name: string

  /**
   * What it includes, for clients, or `null`.
   */
  @Column({ type: 'varchar', nullable: true })
  description: string | null

  /**
   * How long it takes, in minutes.
   */
  @Column({ type: 'integer' })
  duration: number

  /**
   * What it costs, in the smallest unit of the business's currency: `25000` millimes is 25 TND, `2500`
   * cents is 25 EUR. A whole number, so sums are exact.
   */
  @Column({ type: 'integer' })
  price: number

  /**
   * Whether clients can book it; `false` hides it from them.
   */
  @Column({ type: 'boolean', default: true })
  isActive: boolean

  /**
   * The people who perform it.
   * Not loaded unless asked for; {@link ServiceEntity#to} needs it.
   */
  @ManyToMany(() => StaffEntity, { onDelete: 'CASCADE' })
  @JoinTable({ name: 'services_staff', joinColumn: { name: 'service_id' }, inverseJoinColumn: { name: 'staff_id' } })
  staff: StaffEntity[]

  /**
   * When it was deleted, or `null`. Only one with bookings is kept, so they still show its name.
   * TypeORM leaves it out of everything else, unless asked with `withDeleted`.
   */
  @DeleteDateColumn({ type: 'timestamptz' })
  deletedAt: Date | null

  //#endregion

  //#region Serialization

  /**
   * The service as the API sends it.
   * Load {@link ServiceEntity#staff} and {@link ServiceEntity#resourceType} first.
   *
   * @param currency The business's currency, which the price is in.
   * @returns A {@link Service}: every column, and the ids of the people who perform it, in order.
   */
  to(currency: Currency): Service {
    return {
      id: this.id,
      businessId: this.businessId,
      resourceType: this.resourceType && { id: this.resourceType.id, name: this.resourceType.name },
      name: this.name,
      description: this.description,
      duration: this.duration,
      price: this.price,
      currency,
      isActive: this.isActive,
      staffIds: this.staff.map(({ id }) => id).sort((a, b) => a - b),
      createdAt: this.createdAt.toISOString(),
      updatedAt: this.updatedAt.toISOString(),
    }
  }

  //#endregion
}
