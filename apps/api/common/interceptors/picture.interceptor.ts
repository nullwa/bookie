import { HttpException, Injectable } from '@nestjs/common'
import type { CallHandler, ExecutionContext } from '@nestjs/common'
import { FileInterceptor } from '@nestjs/platform-express'

import { PICTURE_MAX_SIZE } from '@bookie/kit'

import { ApiException } from '@/common/exceptions/api.exception'

/**
 * Reads the picture of a form, from its `picture` field, in memory.
 * It stops reading past {@link PICTURE_MAX_SIZE}. Whether it's a picture is checked when it's saved.
 */
@Injectable()
export class PictureInterceptor extends FileInterceptor('picture', { limits: { fileSize: PICTURE_MAX_SIZE, files: 1 } }) {
  /**
   * Reads the form before the controller runs.
   *
   * @param context The current request.
   * @param next The rest of the pipeline, ending with the controller.
   * @returns What the controller answers.
   * @throws ApiException `PICTURE_INVALID` (400) if it's too heavy, or in another field.
   */
  override async intercept(context: ExecutionContext, next: CallHandler) {
    try {
      return await super.intercept(context, next)
    } catch (error) {
      if (error instanceof HttpException) throw new ApiException('PICTURE_INVALID')
      throw error
    }
  }
}
