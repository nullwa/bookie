import type { z } from 'zod'

/** A class that carries a Zod schema, so the API's global ZodValidationPipe knows how to validate it. */
export interface ZodDtoClass<T extends z.ZodType = z.ZodType> {
  new (): z.output<T>
  readonly schema: T
}

/**
 * Turns a Zod schema into a class the API (NestJS) can use as a parameter type. Nest's global pipe
 * only sees a parameter's type through decorator metadata, which records classes only: a bare
 * schema or `type` would be invisible to it.
 *
 *   export class LoginDto extends createZodDto(loginSchema) {}
 *   login(@Body() body: LoginDto) {}   // body is validated and typed as z.output<typeof loginSchema>
 *
 * Use z.strictObject for request bodies: unknown fields are then rejected, not silently stripped,
 * which blocks mass-assignment (a caller sending `role: 'business-owner'`).
 */
export function createZodDto<T extends z.ZodType>(schema: T): ZodDtoClass<T> {
  class ZodDto {
    static readonly schema = schema
  }
  return ZodDto as unknown as ZodDtoClass<T>
}

/** Whether a value is a class made by createZodDto: the API's validation pipe and its docs look for these. */
export function isZodDto(value: unknown): value is ZodDtoClass {
  if (typeof value !== 'function' || !('schema' in value)) return false
  const { schema } = value
  return typeof schema === 'object' && schema !== null && 'safeParse' in schema
}
