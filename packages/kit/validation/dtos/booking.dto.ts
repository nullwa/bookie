import { cancelBookingSchema, createBookingSchema, listBookingsSchema, setAttendanceSchema, updateBookingSchema } from '../../schemas/booking.schema.ts'
import { createZodDto } from '../create-zod-dto.ts'

/**
 * Query of `GET /bookings`, for `@Query()`.
 * Validated by {@link listBookingsSchema}: the ids and `page` come out as positive integers, `status` as a list.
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

/**
 * Body of `POST /bookings/:id/cancel`.
 * Validated by {@link cancelBookingSchema}: no body at all comes out as `{}`.
 */
export class CancelBookingDto extends createZodDto(cancelBookingSchema) {}

/**
 * Body of `POST /bookings/:id/attendance`.
 * Validated by {@link setAttendanceSchema}.
 */
export class SetAttendanceDto extends createZodDto(setAttendanceSchema) {}
