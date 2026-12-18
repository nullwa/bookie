import { createHash } from 'node:crypto'

import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { IsNull, LessThan, Repository } from 'typeorm'

import type { CreateUserDto, User } from '@bookie/kit'

import { UserTokenEntity } from '@/modules/users/entities/user-token.entity'
import { UserEntity } from '@/modules/users/entities/user.entity'

/** How a token is stored: its SHA-256. Enough for a signed JWT, which can't be guessed. */
export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex')

/** A hash checked against when the email is unknown, made once, the first time it's needed. */
let timingHashPromise: Promise<string> | undefined
const timingHash = () => (timingHashPromise ??= Bun.password.hash(crypto.randomUUID(), { algorithm: 'argon2id' }))

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(UserEntity) private readonly _userRepository: Repository<UserEntity>,
    @InjectRepository(UserTokenEntity) private readonly _userTokenRepository: Repository<UserTokenEntity>
  ) {}

  /**
   * Creates an account. The entity hashes the password and gives the role's abilities before the insert.
   * A taken email fails on the users_email_unique constraint: the exception filter answers it as
   * EMAIL_ALREADY_USED (PG_CONSTRAINT_ERRORS in @bookie/kit).
   *
   * Returns the user reloaded from the database, so every column (defaults included) is filled.
   */
  async create(dto: CreateUserDto): Promise<User> {
    const user: UserEntity = await this._userRepository.save(this._userRepository.create(dto))
    return user.to()
  }

  /**
   * The user with this email, if the password matches theirs; null for an unknown email, a wrong
   * password, or an account without a password (Google only). An unknown email still costs one
   * hash check, so the answer takes as long either way and its timing doesn't reveal the account.
   */
  async checkPassword(email: string, password: string): Promise<User | null> {
    const user = await this._userRepository.createQueryBuilder('u').addSelect('u.password').where('u.email = :email', { email }).getOne()

    if (!user) {
      await Bun.password.verify(password, await timingHash())
      return null
    }
    return (await user.comparePassword(password)) ? user.to() : null
  }

  /** The user with this id, or null if there is none. */
  async findById(id: number): Promise<User | null> {
    const user = await this._userRepository.findOneBy({ id })
    return user?.to() ?? null
  }

  /** Stores a refresh token of this user, as its hash, and clears their expired ones so the table doesn't grow forever. */
  async addToken(userId: number, token: string, expiresAt: Date): Promise<void> {
    await this._userTokenRepository.delete({ userId, expiresAt: LessThan(new Date()) })
    await this._userTokenRepository.insert({ userId, tokenHash: hashToken(token), expiresAt })
  }

  /**
   * Marks a stored refresh token as used. True the first time; false if it isn't stored (signed out,
   * expired and cleared, or never given) or was already used. Only one of two requests racing with the
   * same token gets true.
   *
   * A token used a second time was most likely stolen: the thief or the user already swapped it.
   * Every refresh token of its user is then deleted, so both must sign in again.
   */
  async consumeToken(token: string): Promise<boolean> {
    const tokenHash = hashToken(token)
    const { affected } = await this._userTokenRepository.update({ tokenHash, usedAt: IsNull() }, { usedAt: new Date() })
    if (affected) return true

    const reused = await this._userTokenRepository.findOneBy({ tokenHash })
    if (reused) await this.revokeAllTokens(reused.userId)
    return false
  }

  /**
   * Deletes every refresh token of this user: they're signed out of every device once their access
   * tokens expire (AUTH_ACCESS_TTL). Returns how many tokens were deleted.
   */
  async revokeAllTokens(userId: number): Promise<number> {
    const { affected } = await this._userTokenRepository.delete({ userId })
    return affected ?? 0
  }

  /** Deletes a stored refresh token (sign out). An unknown token is ignored. */
  async deleteToken(token: string): Promise<void> {
    await this._userTokenRepository.delete({ tokenHash: hashToken(token) })
  }
}
