import { UseInterceptors, applyDecorators } from '@nestjs/common'
import { ApiBody, ApiConsumes } from '@nestjs/swagger'

import { PictureInterceptor } from '@/common/interceptors/picture.interceptor'

/**
 * Makes a route take a picture: a `multipart/form-data` form with a `picture` field.
 * The controller gets it with `@UploadedFile()`, or `undefined` if there is none.
 *
 * @returns The decorator, which also describes the form in the API docs.
 * @example
 * @PictureUpload()
 * @Put('me/avatar')
 * setAvatar(@UploadedFile() picture?: UploadedPicture) {}
 */
export const PictureUpload = () =>
  applyDecorators(
    UseInterceptors(PictureInterceptor),
    ApiConsumes('multipart/form-data'),
    ApiBody({ schema: { type: 'object', required: ['picture'], properties: { picture: { type: 'string', format: 'binary', description: 'A JPEG, PNG or WebP picture of 5 MB at most.' } } } })
  )
