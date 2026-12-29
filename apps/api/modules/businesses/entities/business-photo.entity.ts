import { Column, Entity, ForeignKey, Index } from 'typeorm'

import type { BusinessPhoto } from '@bookie/kit'

import { BaseEntity } from '@/database/entities/base.entity'
import { BusinessEntity } from '@/modules/businesses/entities/business.entity'

/**
 * A photo of a business, besides its logo: `BUSINESS_MAX_PHOTOS` at most.
 * Its file is kept by `PicturesService`, which deletes it once no row has its address.
 */
@Entity('business_photos')
export class BusinessPhotoEntity extends BaseEntity {
  //#region Properties

  /**
   * Id of the business. Deleting the business deletes the row.
   */
  @Index('business_photos_business_id_index')
  @ForeignKey(() => BusinessEntity, { onDelete: 'CASCADE' })
  @Column({ type: 'integer' })
  businessId: number

  /**
   * The address of the picture.
   */
  @Column({ type: 'varchar' })
  url: string

  /**
   * Its place among the photos of the business, the lowest first. There may be gaps.
   */
  @Column({ type: 'integer' })
  position: number

  //#endregion

  //#region Serialization

  /**
   * The photo as the API sends it.
   *
   * @returns A {@link BusinessPhoto}.
   */
  to(): BusinessPhoto {
    return { id: this.id, url: this.url }
  }

  //#endregion
}
