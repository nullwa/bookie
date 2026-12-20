import { Injectable } from '@nestjs/common'
import { map } from 'rxjs'
import type { CallHandler, ExecutionContext, NestInterceptor } from '@nestjs/common'
import type { Observable } from 'rxjs'

import type { ApiSuccess } from '@bookie/kit'

/**
 * Registered globally: wraps what a controller returns as an {@link ApiSuccess}.
 * Controllers return plain data; `return user` reaches the client as `{ success: true, data: user }`.
 * A controller that returns nothing sends `{ success: true, data: null }`.
 */
@Injectable()
export class ResponseInterceptor<T> implements NestInterceptor<T, ApiSuccess<T | null>> {
  /**
   * Wraps the controller's result once it's ready.
   *
   * @param _context The current request (unused).
   * @param next The rest of the pipeline, ending with the controller.
   * @returns The result as `{ success: true, data }`.
   */
  intercept(_context: ExecutionContext, next: CallHandler<T>): Observable<ApiSuccess<T | null>> {
    return next.handle().pipe(map((data) => ({ success: true, data: data ?? null })))
  }
}
