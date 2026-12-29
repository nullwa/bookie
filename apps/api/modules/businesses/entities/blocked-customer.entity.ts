import { Column, Entity, ForeignKey, Index, Unique } from 'typeorm'

import { BaseEntity } from '@/database/entities/base.entity'
import { BusinessEntity } from '@/modules/businesses/entities/business.entity'
import { UserEntity } from '@/modules/users/entities/user.entity'

/**
 * A customer who can't book at a business themselves anymore, because it blocked them.
 * Only there: every other business still takes their bookings. A placeholder can be blocked too, and whoever takes over
 * its bookings then is.
 */
@Entity('blocked_customers')
@Unique('blocked_customers_business_id_customer_id_unique', ['businessId', 'customerId'])
export class BlockedCustomerEntity extends BaseEntity {
  //#region Properties

  /**
   * Id of the business. Deleting the business deletes the row.
   */
  @ForeignKey(() => BusinessEntity, { onDelete: 'CASCADE' })
  @Column({ type: 'integer' })
  businessId: number

  /**
   * Id of the customer's account, or placeholder. Deleting it deletes the row.
   */
  @Index('blocked_customers_customer_id_index')
  @ForeignKey(() => UserEntity, { onDelete: 'CASCADE' })
  @Column({ type: 'integer' })
  customerId: number

  //#endregion
}
