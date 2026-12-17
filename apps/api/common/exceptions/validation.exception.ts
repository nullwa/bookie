import type { z } from 'zod'

import type { ApiValidationIssue } from '@bookie/kit'

import { ApiException } from '@/common/exceptions/api.exception'

/** Thrown by the Zod pipe on invalid input: VALIDATION_FAILED, with the issues per field. */
export class ValidationException extends ApiException {
  readonly issues: ApiValidationIssue[]

  constructor(error: z.ZodError) {
    super('VALIDATION_FAILED')
    this.issues = error.issues.map((issue) => ({
      path: issue.path.join('.'),
      message: issue.message,
    }))
  }
}
