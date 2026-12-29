import { Module } from '@nestjs/common'

import { PicturesService } from '@/modules/pictures/pictures.service'
import { PicturesTasks } from '@/modules/pictures/pictures.task'

/**
 * The files of the uploaded pictures.
 * Exports {@link PicturesService}; a feature module imports this module to keep its own pictures. {@link PicturesTasks}
 * deletes those nothing shows anymore.
 */
@Module({
  providers: [PicturesService, PicturesTasks],
  exports: [PicturesService],
})
export class PicturesModule {}
