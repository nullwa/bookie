import { Column, Entity, Index, JoinColumn, JoinTable, ManyToMany, ManyToOne } from 'typeorm'

import type { Currency, Service } from '@bookie/kit'

import { BaseEntity } from '@/database/entities/base.entity'
import { BusinessEntity } from '@/modules/businesses/entities/business.entity'
import { StaffEntity } from '@/modules/staff/entities/staff.entity'

/**
 * Something clients can book at a business.
 * - Performed by people of that business (`services_staff`): the owner, managers or staff.
 * - Deleting the business deletes its services; deleting a staff account takes them off theirs.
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

  //#endregion

  //#region Serialization

  /**
   * The service as the API sends it.
   * Load {@link ServiceEntity#staff} first.
   *
   * @param currency The business's currency, which the price is in.
   * @returns A {@link Service}: every column, and the ids of the people who perform it, in order.
   */
  to(currency: Currency): Service {
    return {
      id: this.id,
      businessId: this.businessId,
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
