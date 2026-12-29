/**
 * The pictures that can be uploaded, by the extension of their file. No SVG: it can hold scripts.
 */
export const PICTURE_TYPES = ['jpg', 'png', 'webp'] as const

/**
 * How heavy an uploaded picture can be, in bytes: 5 MB.
 */
export const PICTURE_MAX_SIZE = 5 * 1024 * 1024
