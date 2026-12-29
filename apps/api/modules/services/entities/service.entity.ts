import { Column, DeleteDateColumn, Entity, Index, JoinColumn, JoinTable, ManyToMany, ManyToOne } from 'typeorm'

import type { Currency, Service } from '@bookie/kit'

import { BaseEntity } from '@/database/entities/base.entity'
import { BusinessEntity } from '@/modules/businesses/entities/business.entity'
import { ResourceTypeEntity } from '@/modules/resources/entities/resource-type.entity'
import { StaffEntity } from '@/modules/staff/entities/staff.entity'

/**
 * Something clients can book at a business.
 * - Performed by people of that business (`services_staff`): the owner, managers or staff. One with
 *   a type of resource takes one of the business's resources of that type, as well ({@link ServiceEntity#needsBoth}) or
 *   instead: nobody performs it then.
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
   * Id of the type of resource a booking takes, or `null` for none. Never changes.
   */
  @Column({ type: 'integer', nullable: true })
  resourceTypeId: number | null

  /**
   * The type of resource a booking takes, or `null` for none.
   * Not loaded unless asked for; {@link ServiceEntity#to} needs it.
   */
  @ManyToOne(() => ResourceTypeEntity)
  @JoinColumn({ name: 'resource_type_id' })
  resourceType: ResourceTypeEntity | null

  /**
   * Whether a booking takes both a resource and the time of someone who performs it. Never changes.
   * `false` for a service that takes only one of them. Kept apart from {@link ServiceEntity#staff}: a massage whose last
   * masseur left can't be booked, instead of only taking its room.
   */
  @Column({ type: 'boolean', default: false })
  needsBoth: boolean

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
   * How long the person and the resource stay busy after it, in minutes; `0` for no break.
   * A booking keeps its own (`busy_until`), so a change only counts for new ones.
   */
  @Column({ type: 'integer', default: 0 })
  breakAfter: number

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

  //#region What it takes

  /**
   * Whether a booking takes the time of someone who performs it.
   *
   * @returns `true` if it does, with or without a resource; `false` if it only takes a resource.
   */
  needsStaff(): boolean {
    return this.resourceTypeId === null || this.needsBoth
  }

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
      needsStaff: this.needsStaff(),
      name: this.name,
      description: this.description,
      duration: this.duration,
      breakAfter: this.breakAfter,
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
