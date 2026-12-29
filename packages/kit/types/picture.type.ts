import type { PICTURE_TYPES } from '../constants/picture.constant.ts'

/**
 * One of {@link PICTURE_TYPES}, e.g. `'jpg'`.
 */
export type PictureType = (typeof PICTURE_TYPES)[number]

/**
 * A picture as a request sends it, in the `picture` field of a form: not checked yet, only its size.
 */
export interface UploadedPicture {
  buffer: Uint8Array
}
