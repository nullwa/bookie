import { businessCustomerParamsSchema, businessPhotoParamsSchema, businessSlugParamsSchema, createBusinessSchema, findBusinessesSchema, listCustomersSchema, orderPhotosSchema, updateBusinessSchema } from '../../schemas/business.schema.ts'
import { createZodDto } from '../create-zod-dto.ts'

/**
 * Query of `GET /businesses`, for `@Query()`.
 * Validated by {@link findBusinessesSchema}: `page` comes out as a positive integer, `1` unless given.
 */
export class FindBusinessesDto extends createZodDto(findBusinessesSchema) {}

/**
 * Route parameters of `GET /businesses/:slug`, for `@Param()`.
 * Validated by {@link businessSlugParamsSchema}.
 */
export class BusinessSlugParamsDto extends createZodDto(businessSlugParamsSchema) {}

/**
 * Body of `POST /businesses`.
 * Validated by {@link createBusinessSchema}: fields left out come out as `null`, `timezone` as
 * `Africa/Tunis` and `currency` as `TND`.
 */
export class CreateBusinessDto extends createZodDto(createBusinessSchema) {}

/**
 * Body of `PATCH /businesses/mine/:id`: only the fields sent are changed.
 * Validated by {@link updateBusinessSchema}.
 */
export class UpdateBusinessDto extends createZodDto(updateBusinessSchema) {}

/**
 * Query of `GET /businesses/mine/:id/customers`, for `@Query()`.
 * Validated by {@link listCustomersSchema}: `page` comes out as a positive integer, `1` unless given.
 */
export class ListCustomersDto extends createZodDto(listCustomersSchema) {}

/**
 * Route parameters of `POST /businesses/mine/:id/customers/:customerId/block` and `…/unblock`, for `@Param()`.
 * Validated by {@link businessCustomerParamsSchema}: both ids come out as positive integers.
 */
export class BusinessCustomerParamsDto extends createZodDto(businessCustomerParamsSchema) {}

/**
 * Route parameters of `DELETE /businesses/mine/:id/photos/:photoId`, for `@Param()`.
 * Validated by {@link businessPhotoParamsSchema}: both ids come out as positive integers.
 */
export class BusinessPhotoParamsDto extends createZodDto(businessPhotoParamsSchema) {}

/**
 * Body of `PUT /businesses/mine/:id/photos`.
 * Validated by {@link orderPhotosSchema}.
 */
export class OrderPhotosDto extends createZodDto(orderPhotosSchema) {}
