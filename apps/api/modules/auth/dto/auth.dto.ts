import { createZodDto, registerSchema } from '@bookie/kit'

export class RegisterDto extends createZodDto(registerSchema) {}
