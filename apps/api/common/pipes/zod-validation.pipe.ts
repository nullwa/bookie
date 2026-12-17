import { Injectable } from '@nestjs/common'
import type { ArgumentMetadata, PipeTransform } from '@nestjs/common'
import type { z } from 'zod'

import type { ZodDtoClass } from '@bookie/kit'

import { ValidationException } from '@/common/exceptions/validation.exception'

/**
 * Registered globally: validates @Body(), @Query() and @Param() whose type comes from createZodDto,
 * and replaces the value with the parsed result (coerced, defaults applied).
 * Any other parameter passes through untouched.
 */
@Injectable()
export class ZodValidationPipe implements PipeTransform {
  transform(value: unknown, { type, metatype }: ArgumentMetadata) {
    if (type === 'custom' || !isZodDto(metatype)) {
      return value
    }

    const result = metatype.schema.safeParse(value)
    if (!result.success) {
      throw new ValidationException(result.error)
    }
    return result.data
  }
}

function isZodDto(metatype: unknown): metatype is ZodDtoClass {
  return typeof metatype === 'function' && 'schema' in metatype && isZodSchema(metatype.schema)
}

function isZodSchema(value: unknown): value is z.ZodType {
  return typeof value === 'object' && value !== null && 'safeParse' in value
}
