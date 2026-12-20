import type { z } from 'zod'

import type { ApiValidationIssue } from '@bookie/kit'

import { ApiException } from '@/common/exceptions/api.exception'

/**
 * Thrown by `ZodValidationPipe` on invalid input: `VALIDATION_FAILED` (400), with the issues per field.
 */
export class ValidationException extends ApiException {
  /**
   * The invalid fields, each with its path (e.g. `address.city`) and message.
   */
  readonly issues: ApiValidationIssue[]

  /**
   * Creates the error from what Zod reported.
   *
   * @param error The error of the failed parse.
   */
  constructor(error: z.ZodError) {
    super('VALIDATION_FAILED')
    this.issues = error.issues.map((issue) => ({
      path: issue.path.join('.'),
      message: issue.message,
    }))
  }
}
