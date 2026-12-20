import type { z } from 'zod'

/**
 * A class that carries a Zod schema, so the API's global `ZodValidationPipe` knows how to validate it.
 *
 * @template T The schema.
 */
export interface ZodDtoClass<T extends z.ZodType = z.ZodType> {
  new (): z.output<T>

  /**
   * The schema that validates and parses the value.
   */
  readonly schema: T
}

/**
 * Turns a Zod schema into a class the API (NestJS) can use as a parameter type.
 * Nest's global pipe only sees a parameter's type through decorator metadata, which records classes
 * only: a bare schema or `type` would be invisible to it.
 *
 * Use `z.strictObject` for request bodies: unknown fields are then rejected, not silently stripped,
 * which blocks mass-assignment (a caller sending `role: 'admin'`).
 *
 * @param schema The schema of the request part (body, query or params).
 * @returns A class to extend, named `…Dto`.
 * @example
 * export class LoginDto extends createZodDto(loginSchema) {}
 * login(@Body() dto: LoginDto) {} // dto is validated and typed as z.output<typeof loginSchema>
 */
export function createZodDto<T extends z.ZodType>(schema: T): ZodDtoClass<T> {
  class ZodDto {
    static readonly schema = schema
  }
  return ZodDto as unknown as ZodDtoClass<T>
}

/**
 * Whether a value is a class made by {@link createZodDto}.
 * The API's validation pipe and its docs look for these.
 *
 * @param value Any value, e.g. a parameter's type.
 * @returns `true` for a Zod DTO class.
 */
export function isZodDto(value: unknown): value is ZodDtoClass {
  if (typeof value !== 'function' || !('schema' in value)) return false
  const { schema } = value
  return typeof schema === 'object' && schema !== null && 'safeParse' in schema
}
