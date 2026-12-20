import { Injectable } from '@nestjs/common'
import type { ArgumentMetadata, PipeTransform } from '@nestjs/common'

import { isZodDto } from '@bookie/kit'

import { ValidationException } from '@/common/exceptions/validation.exception'

/**
 * Registered globally: validates `@Body()`, `@Query()` and `@Param()` whose type comes from `createZodDto`.
 * Replaces the value with the parsed result (coerced, defaults applied). Any other parameter passes
 * through untouched.
 */
@Injectable()
export class ZodValidationPipe implements PipeTransform {
  /**
   * Parses one parameter with its DTO's schema.
   *
   * @param value The parameter as received.
   * @param metadata Where the parameter comes from and its declared type.
   * @returns The parsed value, or the value as received for a parameter that isn't a Zod DTO.
   * @throws ValidationException `VALIDATION_FAILED` (400) with the invalid fields.
   */
  transform(value: unknown, { type, metatype }: ArgumentMetadata) {
    if (type === 'custom' || !isZodDto(metatype)) return value

    const result = metatype.schema.safeParse(value)
    if (!result.success) throw new ValidationException(result.error)

    return result.data
  }
}
