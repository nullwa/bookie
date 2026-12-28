import { createBookingSchema, listBookingsSchema, updateBookingSchema } from '../../schemas/booking.schema.ts'
import { createZodDto } from '../create-zod-dto.ts'

/**
 * Query of `GET /bookings`, for `@Query()`.
 * Validated by {@link listBookingsSchema}: `businessId` comes out as a positive integer, if given.
 */
export class ListBookingsDto extends createZodDto(listBookingsSchema) {}

/**
 * Body of `POST /bookings`.
 * Validated by {@link createBookingSchema}.
 */
export class CreateBookingDto extends createZodDto(createBookingSchema) {}

/**
 * Body of `PATCH /bookings/:id`: only the fields sent are changed.
 * Validated by {@link updateBookingSchema}.
 */
export class UpdateBookingDto extends createZodDto(updateBookingSchema) {}
