import { Injectable } from '@nestjs/common'
import type { CallHandler, ExecutionContext, NestInterceptor } from '@nestjs/common'
import type { ApiSuccess } from '@bookie/kit'
import { map } from 'rxjs'
import type { Observable } from 'rxjs'

/**
 * Registered globally: wraps what a controller returns as an ApiSuccess (see @bookie/kit).
 * Controllers return plain data; `return user` reaches the client as { success: true, data: user }.
 * A controller that returns nothing sends { success: true, data: null }.
 */
@Injectable()
export class ResponseInterceptor<T> implements NestInterceptor<T, ApiSuccess<T | null>> {
  intercept(_context: ExecutionContext, next: CallHandler<T>): Observable<ApiSuccess<T | null>> {
    return next.handle().pipe(map((data) => ({ success: true, data: data ?? null })))
  }
}
