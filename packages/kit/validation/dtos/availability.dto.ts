import { createBlockedTimeSchema, findAvailabilitySchema, listBlockedTimesSchema, readOpeningHoursSchema, setOpeningHoursSchema } from '../../schemas/availability.schema.ts'
import { createZodDto } from '../create-zod-dto.ts'

/**
 * Query of `GET /availability/hours`, for `@Query()`.
 * Validated by {@link readOpeningHoursSchema}: `businessId` comes out as a positive integer.
 */
export class ReadOpeningHoursDto extends createZodDto(readOpeningHoursSchema) {}

/**
 * Body of `PUT /availability/hours`.
 * Validated by {@link setOpeningHoursSchema}.
 */
export class SetOpeningHoursDto extends createZodDto(setOpeningHoursSchema) {}

/**
 * Query of `GET /availability/blocked`, for `@Query()`.
 * Validated by {@link listBlockedTimesSchema}: `businessId` comes out as a positive integer.
 */
export class ListBlockedTimesDto extends createZodDto(listBlockedTimesSchema) {}

/**
 * Body of `POST /availability/blocked`.
 * Validated by {@link createBlockedTimeSchema}: `staffId` and `resourceId` default to `null`, the whole business.
 */
export class CreateBlockedTimeDto extends createZodDto(createBlockedTimeSchema) {}

/**
 * Query of `GET /availability`, for `@Query()`.
 * Validated by {@link findAvailabilitySchema}: the ids come out as positive integers.
 */
export class FindAvailabilityDto extends createZodDto(findAvailabilitySchema) {}
