import { createDayOffSchema, findAvailabilitySchema, listDaysOffSchema, readOpeningHoursSchema, setOpeningHoursSchema } from '../../schemas/availability.schema.ts'
import { createZodDto } from '../create-zod-dto.ts'

/**
 * Query of `GET /availability/hours`, for `@Query()`.
 * Validated by {@link readOpeningHoursSchema}: the ids come out as positive integers.
 */
export class ReadOpeningHoursDto extends createZodDto(readOpeningHoursSchema) {}

/**
 * Body of `PUT /availability/hours`.
 * Validated by {@link setOpeningHoursSchema}: `staffId` defaults to `null`, the business itself.
 */
export class SetOpeningHoursDto extends createZodDto(setOpeningHoursSchema) {}

/**
 * Query of `GET /availability/days-off`, for `@Query()`.
 * Validated by {@link listDaysOffSchema}: `businessId` comes out as a positive integer.
 */
export class ListDaysOffDto extends createZodDto(listDaysOffSchema) {}

/**
 * Body of `POST /availability/days-off`.
 * Validated by {@link createDayOffSchema}: `staffId` defaults to `null`, the business itself.
 */
export class CreateDayOffDto extends createZodDto(createDayOffSchema) {}

/**
 * Query of `GET /availability`, for `@Query()`.
 * Validated by {@link findAvailabilitySchema}: the ids come out as positive integers.
 */
export class FindAvailabilityDto extends createZodDto(findAvailabilitySchema) {}
