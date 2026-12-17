import { BadRequestException } from '@nestjs/common'
import { API_ERRORS } from '@bookie/kit'
import type { ApiValidationIssue } from '@bookie/kit'
import type { z } from 'zod'

/** Thrown on invalid input; the exception filter answers it as VALIDATION_FAILED with `issues`. */
export class ValidationException extends BadRequestException {
  readonly issues: ApiValidationIssue[]

  constructor(error: z.ZodError) {
    super(API_ERRORS.VALIDATION_FAILED)
    this.issues = error.issues.map((issue) => ({
      path: issue.path.join('.'),
      message: issue.message,
    }))
  }
}
