import { createHash } from 'node:crypto'

import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { In, IsNull, LessThan, MoreThan, Not, Repository } from 'typeorm'
import type { EntityManager } from 'typeorm'

import { DELETED_USER_NAME, USERS_PER_PAGE } from '@bookie/kit'
import type { ClientInfo, CreateBookingDto, CreateUserDto, GoogleProfile, ListUsersDto, Plan, RegistrableRole, Session, UpdateUserDto, UploadedPicture, User, UserPage } from '@bookie/kit'

import { ApiException } from '@/common/exceptions/api.exception'
import { lockTeam, moveUntaken } from '@/common/utils/calendar.util'
import { containing } from '@/common/utils/search.util'
import { AvailabilityEntity } from '@/modules/availability/entities/availability.entity'
import { BookingEntity } from '@/modules/bookings/entities/booking.entity'
import { BlockedCustomerEntity } from '@/modules/businesses/entities/blocked-customer.entity'
import { BusinessPhotoEntity } from '@/modules/businesses/entities/business-photo.entity'
import { BusinessEntity } from '@/modules/businesses/entities/business.entity'
import { PicturesService } from '@/modules/pictures/pictures.service'
import { ResourceEntity } from '@/modules/resources/entities/resource.entity'
import { ServiceEntity } from '@/modules/services/entities/service.entity'
import { StaffEntity } from '@/modules/staff/entities/staff.entity'
import { LoginAttemptEntity } from '@/modules/users/entities/login-attempt.entity'
import { UserSessionEntity } from '@/modules/users/entities/user-session.entity'
import { UserTokenEntity } from '@/modules/users/entities/user-token.entity'
import { UserEntity } from '@/modules/users/entities/user.entity'

/**
 * Reads and writes accounts (`users`), their sessions (`user_sessions`) and refresh tokens (`user_tokens`),
 * and counts the sign-ins tried per address (`login_attempts`).
 * Every method returns plain {@link User} objects, never entities, so a password hash can't leak into
 * a response. Placeholders ({@link UserEntity}) are never returned: they aren't accounts anyone uses. Refresh tokens go in and out in clear: only their {@link hashToken | hash} is stored.
 */
@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(UserEntity) private readonly _userRepository: Repository<UserEntity>,
    @InjectRepository(UserSessionEntity) private readonly _userSessionRepository: Repository<UserSessionEntity>,
    @InjectRepository(UserTokenEntity) private readonly _userTokenRepository: Repository<UserTokenEntity>,
    @InjectRepository(LoginAttemptEntity) private readonly _loginAttemptRepository: Repository<LoginAttemptEntity>,
    private readonly _picturesService: PicturesService
  ) {}

  //#region Users

  /**
   * Creates an account.
   * The entity hashes the password and gives the role's abilities before the insert
   * (see {@link UserEntity#hashPassword} and {@link UserEntity#assignAbilitiesByRole}). A client with a
   * phone number takes over the bookings businesses made for it.
   *
   * @param dto The new account, already validated by `createUserSchema`.
   * @returns The saved user, with its id, defaults and timestamps.
   * @throws QueryFailedError on the `users_email_unique` constraint when the email is taken; the
   * exception filter answers it as `EMAIL_ALREADY_USED` (`PG_CONSTRAINT_ERRORS` in `@bookie/kit`).
   * @throws ApiException `PHONE_ALREADY_USED` (409) if another account holds the phone number.
   */
  create({ phone, ...account }: CreateUserDto): Promise<User> {
    return this._userRepository.manager.transaction(async (manager) => {
      const user = await manager.save(manager.create(UserEntity, account))
      if (phone) {
        if (await this._isPhoneTaken(manager, phone)) throw new ApiException('PHONE_ALREADY_USED')
        // The number comes after the placeholder has gone: they can't both hold it.
        if (user.role === 'client') await this._takeOverPlaceholder(manager, user.id, phone)
        await manager.update(UserEntity, { id: user.id }, { phone })
        user.phone = phone
      }
      return user.to()
    })
  }

  /**
   * Finds a user by id, e.g. the `sub` of a token.
   *
   * @param id The user's id.
   * @returns The user, or `null` if there is none.
   */
  async findById(id: number): Promise<User | null> {
    const user = await this._userRepository.findOneBy({ id, email: Not(IsNull()) })
    return user?.to() ?? null
  }

  /**
   * Finds a user by email.
   *
   * @param email The email, already trimmed and lowercased by validation.
   * @returns The user, or `null` if there is none.
   */
  async findByEmail(email: string): Promise<User | null> {
    const user = await this._userRepository.findOneBy({ email })
    return user?.to() ?? null
  }

  /**
   * Lists the accounts, the newest first, each with the businesses they own or work for.
   *
   * @param dto The words to look for in the name, email address, phone number or businesses, the role, and the page,
   * already validated by `listUsersSchema`.
   * @returns That page, empty past the last one. Placeholders and deleted accounts aren't in it.
   */
  async list({ search, role, page }: ListUsersDto): Promise<UserPage> {
    const query = this._userRepository.createQueryBuilder('u').where('u.email IS NOT NULL')
    if (role) query.andWhere('u.role = :role', { role })
    if (search) {
      query.andWhere(
        `(u.email ILIKE :words OR u.first_name || ' ' || u.last_name ILIKE :words OR u.phone ILIKE :words
          OR EXISTS (SELECT 1 FROM staff s JOIN businesses b ON b.id = s.business_id WHERE s.user_id = u.id AND s.deleted_at IS NULL AND b.deleted_at IS NULL AND b.name ILIKE :words))`,
        { words: containing(search) }
      )
    }
    const [users, total] = await query.orderBy('u.id', 'DESC').offset((page - 1) * USERS_PER_PAGE).limit(USERS_PER_PAGE).getManyAndCount()
    const places = await this._userRepository.manager.find(StaffEntity, { where: { userId: In(users.map(({ id }) => id)) }, relations: { business: true }, order: { id: 'ASC' } })
    const businessesOf = (id: number) => places.filter(({ userId }) => userId === id).map(({ business }) => ({ id: business.id, name: business.name, slug: business.slug }))
    return { users: users.map((user) => ({ ...user.to(), businesses: businessesOf(user.id) })), page, perPage: USERS_PER_PAGE, total }
  }

  /**
   * Changes a user's profile picture for an uploaded one.
   *
   * @param id The user's id.
   * @param picture The picture, as the form gave it.
   * @returns The user as it is now, or `null` if there is none.
   * @throws ApiException `PICTURE_INVALID` (400) if the form had no picture.
   */
  async setAvatar(id: number, picture: UploadedPicture | undefined): Promise<User | null> {
    return this.update(id, { avatarUrl: await this._picturesService.save(picture) })
  }

  /**
   * Changes a user's profile: only the fields given.
   * With a new phone number, they take over the bookings businesses made for it. The file of an uploaded picture they
   * no longer have is deleted.
   *
   * @param id The user's id.
   * @param dto The changes, already validated by `updateUserSchema`.
   * @returns The user as it is now, or `null` if there is none.
   * @throws ApiException `PHONE_ALREADY_USED` (409) if another account holds the phone number.
   */
  async update(id: number, dto: UpdateUserDto): Promise<User | null> {
    let previousPicture: string | null = null
    const updated = await this._userRepository.manager.transaction(async (manager) => {
      const user = await manager.findOneBy(UserEntity, { id, email: Not(IsNull()) })
      if (!user) return null
      if (dto.phone && dto.phone !== user.phone) {
        if (await this._isPhoneTaken(manager, dto.phone)) throw new ApiException('PHONE_ALREADY_USED')
        await this._takeOverPlaceholder(manager, id, dto.phone)
      }
      if (dto.avatarUrl !== undefined) previousPicture = user.avatarUrl
      return (await manager.save(Object.assign(user, dto))).to()
    })
    await this._picturesService.discard(previousPicture)
    return updated
  }

  /**
   * Deactivates or reactivates an account.
   * Deactivating also ends every session ({@link UsersService#revokeAllSessions}): the user is signed
   * out everywhere at once, and can't sign in again until reactivated. The bookings nobody has taken that they held
   * go to someone else, if there is anyone.
   *
   * @param id The user's id.
   * @param isActive `false` to deactivate, `true` to reactivate.
   * @returns The user as it is now, or `null` if there is none.
   */
  async setActive(id: number, isActive: boolean): Promise<User | null> {
    await this._userRepository.manager.transaction(async (manager) => {
      const businessIds = (await manager.findBy(StaffEntity, { userId: id })).map(({ businessId }) => businessId)
      await lockTeam(manager, ...businessIds)
      await manager.update(UserEntity, { id, email: Not(IsNull()) }, { isActive })
      if (!isActive) for (const businessId of businessIds) await moveUntaken(manager, businessId)
    })
    if (!isActive) await this.revokeAllSessions(id)
    return this.findById(id)
  }

  /**
   * Puts an owner on a plan.
   * Moving to a lower one deletes nothing: an owner over its limit keeps their businesses, and can't add any.
   *
   * @param id The owner's id.
   * @param plan The new plan.
   * @returns The owner as they are now, or `null` if there is no such user, or they aren't an owner.
   */
  async setPlan(id: number, plan: Plan): Promise<User | null> {
    const { affected } = await this._userRepository.update({ id, role: 'owner' }, { plan })
    return affected ? this.findById(id) : null
  }

  /**
   * Deletes an account for good, once its password is checked.
   * Its sessions and tokens go with it, so every device is signed out at once, and its address is free
   * to register again. An owner's businesses go too, with the accounts of their staff.
   * Not while they, or their businesses, have bookings to come; past ones are kept ({@link UsersService#erase}).
   *
   * @param id The user's id.
   * @param password The current password in clear.
   * @returns The user as they were, or `null` if there is none, the password is wrong, or the account
   * has no password (Google only).
   * @throws ApiException `CONFLICT` (409) while there are bookings to come.
   */
  async deleteAccount(id: number, password: string): Promise<User | null> {
    const user = await this._withPassword(id)
    if (!user || !(await user.comparePassword(password))) return null

    await this._userRepository.manager.transaction(async (manager) => {
      const businessIds = (await manager.find(BusinessEntity, { where: { ownerId: id }, order: { id: 'ASC' } })).map((business) => business.id)
      await lockTeam(manager, ...businessIds)
      // A booking being made for them is waited for, and counts.
      await manager.findOne(UserEntity, { where: { id }, lock: { mode: 'pessimistic_write' } })
      const toCome = { cancelledAt: IsNull(), endsAt: MoreThan(new Date()) }
      if (await manager.existsBy(BookingEntity, [{ customerId: id, ...toCome }, { businessId: In(businessIds), ...toCome }])) throw new ApiException('CONFLICT', 'There are bookings to come: cancel them first.')

      const team = await manager.findBy(StaffEntity, { businessId: In(businessIds), userId: Not(id) })
      await this.erase(manager, team.map(({ userId }) => userId), { keepsNames: true })
      await this.erase(manager, [id])
    })
    return user.to()
  }

  /**
   * Deletes the accounts whose email address was never verified and that nobody uses, past a given age.
   * Whoever registered them never proved they own the address, which becomes free again. Their
   * sessions and tokens go with them. Those with a booking or
   * a session are kept, since clients needn't verify theirs, and so are placeholders, which have none.
   *
   * @param olderThan How old an unverified account must be to go, in seconds.
   * @returns How many accounts were deleted.
   */
  async deleteUnverified(olderThan: number): Promise<number> {
    const { affected } = await this._userRepository.createQueryBuilder().delete().where('email IS NOT NULL AND email_verified_at IS NULL').andWhere('created_at < now() - make_interval(secs => :olderThan)', { olderThan })
      .andWhere('NOT EXISTS (SELECT 1 FROM bookings b WHERE b.customer_id = users.id)')
      .andWhere('NOT EXISTS (SELECT 1 FROM user_sessions s WHERE s.user_id = users.id AND s.expires_at > now())')
      .execute()
    return affected ?? 0
  }

  /**
   * Deletes accounts, and the businesses they own, but not the bookings made with them.
   * What a booking needs is kept for it alone: an account loses everything but its name, and its places,
   * businesses and services are hidden. Whatever has no booking is deleted for good.
   * What they booked for later themselves is cancelled, and what they wrote in their bookings is deleted.
   *
   * @param manager The transaction, which checked that nobody has booked them for later.
   * @param userIds The accounts. For an owner, erase their staff first.
   * @param options `keepsNames`: `true` to keep showing who performed the bookings; `false`, unless given, to
   * replace their names with {@link DELETED_USER_NAME}.
   */
  async erase(manager: EntityManager, userIds: number[], { keepsNames = false } = {}): Promise<void> {
    await manager.update(BookingEntity, { customerId: In(userIds), cancelledAt: IsNull(), startsAt: MoreThan(new Date()) }, { cancelledAt: new Date(), cancelledBy: 'customer' })
    await manager.update(BookingEntity, { customerId: In(userIds) }, { note: null })
    await manager.update(BookingEntity, { customerId: In(userIds), cancelledBy: 'customer' }, { cancelReason: null })
    const rows = await manager.query<{ id: number }[]>(
      `SELECT u.id FROM users u WHERE u.id = ANY($1) AND (
        EXISTS (SELECT 1 FROM bookings b WHERE b.customer_id = u.id)
        OR EXISTS (SELECT 1 FROM bookings b JOIN staff s ON s.id = b.staff_id WHERE s.user_id = u.id)
        OR EXISTS (SELECT 1 FROM bookings b JOIN businesses o ON o.id = b.business_id WHERE o.owner_id = u.id))`,
      [userIds]
    )
    const keptIds = rows.map(({ id }) => id)
    await manager.delete(UserEntity, { id: In(userIds.filter((id) => !keptIds.includes(id))) })
    if (!keptIds.length) return

    for (const { id: businessId } of await manager.findBy(BusinessEntity, { ownerId: In(keptIds) })) {
      await this._removeBusiness(manager, businessId)
    }

    await this._removePlaces(manager, (await manager.findBy(StaffEntity, { userId: In(keptIds) })).map(({ id }) => id))
    await manager.delete(BlockedCustomerEntity, { customerId: In(keptIds) })
    await manager.delete(UserSessionEntity, { userId: In(keptIds) })
    // `update` skips the entity hooks, so `null` is stored as is.
    await manager.update(UserEntity, { id: In(keptIds) }, { email: null, password: null, googleId: null, phone: null, avatarUrl: null, abilities: [], isActive: false, ...(!keepsNames && DELETED_USER_NAME) })
  }

  /**
   * Deletes one business, with the accounts of its staff, but not its owner's nor the bookings made there.
   * Same as when the owner's account goes ({@link UsersService#erase}). The times the owner blocked for themselves there
   * go to another of their businesses, if they have one: they count in all of them.
   *
   * @param manager The transaction, which locked the business's calendar and checked that it has no booking to come.
   * @param businessId The business's id.
   */
  async eraseBusiness(manager: EntityManager, businessId: number): Promise<void> {
    const { ownerId } = await manager.findOneByOrFail(BusinessEntity, { id: businessId })
    const team = await manager.findBy(StaffEntity, { businessId })
    await this.erase(manager, team.filter(({ userId }) => userId !== ownerId).map(({ userId }) => userId), { keepsNames: true })

    const place = team.find(({ userId }) => userId === ownerId)
    if (place) {
      const other = await manager.findOne(StaffEntity, { where: { userId: ownerId, businessId: Not(businessId) }, order: { id: 'ASC' } })
      if (other) await manager.update(AvailabilityEntity, { staffId: place.id }, { staffId: other.id, businessId: other.businessId })
      await this._removePlaces(manager, [place.id])
    }
    await this._removeBusiness(manager, businessId)
  }

  //#endregion

  //#region Customers

  /**
   * Finds the customer with a phone number, or makes a placeholder for them. Without a number, always makes one.
   * The same number is the same customer in every business. An account other than
   * a client's doesn't count until it's verified: it takes over the placeholder then.
   *
   * @param manager The transaction of the booking.
   * @param customer The number, and the name of a new customer; an existing one keeps theirs.
   * @returns The id of their account or placeholder.
   */
  async findOrCreateCustomer(manager: EntityManager, { firstName, lastName, phone }: NonNullable<CreateBookingDto['customer']>): Promise<number> {
    if (!phone) return (await manager.save(manager.create(UserEntity, { firstName, lastName }))).id
    // Nothing is inserted if someone has the number, even if two bookings for a new one race.
    await manager.createQueryBuilder().insert().into(UserEntity).values({ firstName, lastName, phone }).orIgnore().execute()
    const customer = await manager.findOneOrFail(UserEntity, {
      where: [
        { phone, role: 'client' },
        { phone, emailVerifiedAt: Not(IsNull()) },
      ],
    })
    return customer.id
  }

  //#endregion

  //#region Email verification

  /**
   * Marks a user's email address as verified, now.
   * Only while the account still has that address, so a link sent to an old address confirms nothing.
   * Verifying twice is fine: the first date is kept. An owner takes over the bookings businesses made for
   * their phone number; a client already did.
   *
   * @param id The user's id.
   * @param email The address the link was sent to.
   * @returns `true` if the account has this address (now verified); `false` if there is no such
   * account, or its address has changed.
   */
  verifyEmail(id: number, email: string): Promise<boolean> {
    return this._userRepository.manager.transaction(async (manager) => {
      const user = await manager.findOne(UserEntity, { where: { id, email }, lock: { mode: 'pessimistic_write' } })
      if (user && !user.emailVerifiedAt) {
        await this._markVerified(manager, user)
        await manager.save(user)
      }
      return Boolean(user)
    })
  }

  /**
   * The clients to remind to verify their address: active, unverified past a given age, and not emailed a
   * link since they reached it. The reminder is such an email, so each is reminded once.
   *
   * @param age How old the account must be, in seconds.
   * @returns The clients.
   */
  async findToRemind(age: number): Promise<User[]> {
    const users = await this._userRepository
      .createQueryBuilder('u')
      .where("u.role = 'client' AND u.is_active AND u.email IS NOT NULL AND u.email_verified_at IS NULL")
      .andWhere('u.created_at < now() - make_interval(secs => :age)', { age })
      .andWhere('(u.verification_email_sent_at IS NULL OR u.verification_email_sent_at < u.created_at + make_interval(secs => :age))')
      .orderBy('u.id')
      .getMany()
    return users.map((user) => user.to())
  }

  /**
   * Claims the right to send a user a verification email now, at most once per cooldown.
   * Atomic: of two requests racing for the same user, only one gets `true`. Records the time of the
   * claim, which starts the next cooldown.
   *
   * @param id The user's id.
   * @param cooldown The least time between two emails, in seconds.
   * @returns `true` if the email may be sent; `false` if the address is already verified, or the last
   * email is more recent than the cooldown.
   */
  claimVerificationEmail(id: number, cooldown: number): Promise<boolean> {
    return this._claimEmail(id, 'verification_email_sent_at', cooldown, 'email_verified_at IS NULL')
  }

  //#endregion

  //#region Password

  /**
   * Checks an email and password pair, for sign-in.
   * An unknown email still costs one hash check ({@link timingHash}), so the answer takes as long
   * either way and its timing doesn't reveal whether the account exists.
   *
   * @param email The email, already trimmed and lowercased by validation.
   * @param password The password in clear.
   * @returns The user if the password matches; `null` for an unknown email, a wrong password, or an
   * account without a password (Google only).
   */
  async checkPassword(email: string, password: string): Promise<User | null> {
    const user = await this._userRepository.createQueryBuilder('u').addSelect('u.password').where('u.email = :email', { email }).getOne()

    if (!user) {
      await Bun.password.verify(password, await timingHash())
      return null
    }
    return (await user.comparePassword(password)) ? user.to() : null
  }

  /**
   * Whether a user can sign in with a password.
   *
   * @param id The user's id.
   * @returns `true` if the account has a password; `false` if it signs in with Google only, or if
   * there is no such user.
   */
  async hasPassword(id: number): Promise<boolean> {
    const user = await this._withPassword(id)
    return Boolean(user?.password)
  }

  /**
   * Sets a new password, once the current one is checked.
   * The entity hashes the new password ({@link UserEntity#hashPassword}).
   *
   * @param id The user's id.
   * @param currentPassword The current password in clear.
   * @param password The new password in clear.
   * @returns The user, or `null` if there is none, the current password is wrong, or the account has
   * no password (Google only).
   */
  async changePassword(id: number, currentPassword: string, password: string): Promise<User | null> {
    const user = await this._withPassword(id)
    if (!user || !(await user.comparePassword(currentPassword))) return null

    user.password = password
    return (await this._userRepository.save(user)).to()
  }

  /**
   * Claims the right to send a user a password reset email now, at most once per cooldown.
   * Atomic, like {@link UsersService#claimVerificationEmail}.
   *
   * @param id The user's id.
   * @param cooldown The least time between two emails, in seconds.
   * @returns `true` if the email may be sent; `false` for a deactivated account, or if the last email is
   * more recent than the cooldown.
   */
  claimPasswordResetEmail(id: number, cooldown: number): Promise<boolean> {
    return this._claimEmail(id, 'password_reset_email_sent_at', cooldown, 'is_active')
  }

  /**
   * The stamp of a user's current password, which a password reset token carries.
   *
   * @param id The user's id.
   * @returns The stamp (see {@link passwordStamp}), or `null` if there is no such user.
   */
  async passwordStampOf(id: number): Promise<string | null> {
    const user = await this._withPassword(id)
    return user ? passwordStamp(user.password) : null
  }

  /**
   * Sets a new password with a reset token's stamp, which must match the current password's.
   * Also marks the address verified: the reset link proved the user reads it. The entity hashes the
   * new password ({@link UserEntity#hashPassword}), which changes the stamp, so the token works once.
   * On an address not verified until now, it unlinks Google: whoever linked it never proved they own the
   * address, and could still sign in.
   *
   * @param id The user's id.
   * @param stamp The stamp the reset token carries.
   * @param password The new password in clear.
   * @returns The user, or `null` if there is none or the stamp doesn't match (the password has changed
   * since the link was sent).
   */
  async resetPassword(id: number, stamp: string, password: string): Promise<User | null> {
    const user = await this._withPassword(id)
    if (!user || passwordStamp(user.password) !== stamp) return null

    return this._userRepository.manager.transaction(async (manager) => {
      user.password = password
      if (!user.emailVerifiedAt) {
        user.googleId = null
        await this._markVerified(manager, user)
      }
      return (await manager.save(user)).to()
    })
  }

  //#endregion

  //#region Google

  /**
   * Finds or makes the account a Google profile signs in to.
   * - An account already linked to this Google account (`google_id`) is used, whatever its email now.
   * - An account with the same email is linked to it. If its address was never verified, whoever
   *   registered it never proved they own it: its password and any other
   *   Google account are removed and its sessions revoked, so only the Google account's owner keeps access. The address is marked verified.
   * - Otherwise an account is created with the role asked for, verified, without a password.
   *
   * Only call it with a profile whose email Google verified (`emailVerified`).
   *
   * @param profile What Google's profile says.
   * @param role The role of a new account; an existing one keeps its own.
   * @returns The user, or `null` if the email belongs to an account linked to another Google account.
   */
  async signInWithGoogle(profile: GoogleProfile, role: RegistrableRole): Promise<User | null> {
    const linked = await this._userRepository.findOneBy({ googleId: profile.sub })
    if (linked) return linked.to()

    const user = await this._userRepository.findOneBy({ email: profile.email })
    if (!user) {
      const { sub: googleId, email, firstName, lastName, avatarUrl } = profile
      return (await this._userRepository.save(this._userRepository.create({ email, firstName, lastName, avatarUrl, googleId, role, emailVerifiedAt: new Date() }))).to()
    }
    if (user.googleId && user.emailVerifiedAt) return null

    const unproven = !user.emailVerifiedAt
    await this._userRepository.update(
      { id: user.id },
      {
        googleId: profile.sub,
        emailVerifiedAt: user.emailVerifiedAt ?? new Date(),
        avatarUrl: user.avatarUrl ?? profile.avatarUrl,
        // `update` skips the entity hooks, so `null` is stored as is: no password.
        ...(unproven && { password: null }),
      }
    )
    if (unproven) await this.revokeAllSessions(user.id)
    return this.findById(user.id)
  }

  /**
   * Links a Google account to a signed-in user, from their settings.
   * The Google account's email may differ from the user's: the user proved who they are by signing in.
   * Linking the same Google account again is fine.
   *
   * @param id The signed-in user.
   * @param profile What Google's profile says.
   * @returns The user, linked; or `null` if this Google account is linked to someone else, or the user
   * is already linked to another Google account (unlink it first).
   */
  async linkGoogle(id: number, profile: GoogleProfile): Promise<User | null> {
    const [user, owner] = await Promise.all([this._userRepository.findOneBy({ id }), this._userRepository.findOneBy({ googleId: profile.sub })])
    if (!user || (owner && owner.id !== id) || (user.googleId && user.googleId !== profile.sub)) return null

    await this._userRepository.update({ id }, { googleId: profile.sub, avatarUrl: user.avatarUrl ?? profile.avatarUrl })
    return this.findById(id)
  }

  /**
   * Unlinks the user's Google account: they then sign in with their password only.
   * Check first that they have one ({@link UsersService#hasPassword}), or they could no longer sign in.
   *
   * @param id The signed-in user.
   * @returns The user, unlinked, or `null` if there is none.
   */
  async unlinkGoogle(id: number): Promise<User | null> {
    await this._userRepository.update({ id }, { googleId: null })
    return this.findById(id)
  }

  //#endregion

  //#region Sessions

  /**
   * Starts a session (a device) for a sign-in.
   * Its first refresh token follows with {@link UsersService#addToken}.
   *
   * @param userId The user signing in.
   * @param client Where the sign-in comes from.
   * @param expiresAt When the session ends unless its refresh token is swapped: the token's expiry.
   * @returns The session's id, for the tokens' `sid`.
   */
  async startSession(userId: number, client: ClientInfo, expiresAt: Date): Promise<number> {
    const { identifiers } = await this._userSessionRepository.insert({ userId, ...clientColumns(client), lastUsedAt: new Date(), expiresAt })
    return (identifiers[0] as { id: number }).id
  }

  /**
   * Finds the signed-in user of an access token, and whether its session still exists.
   * Read on every request (`AuthJwtStrategy`), so a deactivation, a revoked session or a change of
   * rights applies at once.
   *
   * @param userId The token's `sub`.
   * @param sessionId The token's `sid`.
   * @returns The user and `signedIn`: `true` if the session exists and hasn't expired, `false` if it
   * was revoked or is over; or `null` if there is no such user.
   */
  async findSignedIn(userId: number, sessionId: number): Promise<{ user: User; signedIn: boolean } | null> {
    const [user, signedIn] = await Promise.all([this.findById(userId), this._userSessionRepository.existsBy({ id: sessionId, userId, expiresAt: MoreThan(new Date()) })])
    return user && { user, signedIn }
  }

  /**
   * The user's sessions that haven't expired, the most recently used first.
   *
   * @param userId The signed-in user.
   * @param currentSessionId The session the request comes from, marked `current`.
   * @returns The sessions, as the API sends them.
   */
  async listSessions(userId: number, currentSessionId: number): Promise<Session[]> {
    const sessions = await this._userSessionRepository.find({ where: { userId, expiresAt: MoreThan(new Date()) }, order: { lastUsedAt: 'DESC' } })
    return sessions.map(({ id, userAgent, ip, createdAt, lastUsedAt }) => ({
      id,
      userAgent,
      ip,
      createdAt: createdAt.toISOString(),
      lastUsedAt: lastUsedAt.toISOString(),
      current: id === currentSessionId,
    }))
  }

  /**
   * Ends one of the user's sessions: its device is signed out at once.
   *
   * @param userId The signed-in user, who may only end their own sessions.
   * @param sessionId The session to end.
   * @returns `true` if it was ended; `false` if the user has no such session.
   */
  async endSession(userId: number, sessionId: number): Promise<boolean> {
    const { affected } = await this._userSessionRepository.delete({ id: sessionId, userId })
    return Boolean(affected)
  }

  /**
   * Ends the session a refresh token belongs to (sign out on this device).
   * An unknown token is ignored.
   *
   * @param token The refresh token in clear.
   */
  async endSessionOf(token: string): Promise<void> {
    const stored = await this._userTokenRepository.findOneBy({ tokenHash: hashToken(token) })
    if (stored) await this._userSessionRepository.delete({ id: stored.sessionId })
  }

  /**
   * Ends every session of a user, or every one but one: those devices are signed out at once.
   * For signing out everywhere, a password change or reset, or a deactivation.
   *
   * @param userId The user to sign out.
   * @param keepSessionId A session to keep, e.g. the device that changed the password.
   * @returns How many sessions were ended.
   */
  async revokeAllSessions(userId: number, keepSessionId?: number): Promise<number> {
    const { affected } = await this._userSessionRepository.delete({ userId, ...(keepSessionId !== undefined && { id: Not(keepSessionId) }) })
    return affected ?? 0
  }

  /**
   * Deletes the expired sessions and refresh tokens of every user.
   * An expired token can't be used anymore, and a used one no longer needs keeping for theft
   * detection once it has expired.
   *
   * @returns How many sessions were deleted (with their tokens), and how many other tokens.
   */
  async deleteExpiredSessions(): Promise<{ sessions: number; tokens: number }> {
    const now = new Date()
    const sessions = await this._userSessionRepository.delete({ expiresAt: LessThan(now) })
    const tokens = await this._userTokenRepository.delete({ expiresAt: LessThan(now) })
    return { sessions: sessions.affected ?? 0, tokens: tokens.affected ?? 0 }
  }

  //#endregion

  //#region Refresh tokens

  /**
   * Stores a refresh token given to a session, and records the session as used now.
   * The session then lasts as long as this token.
   *
   * @param userId The user the token was given to.
   * @param sessionId The session it belongs to.
   * @param token The refresh token in clear; only its hash is stored.
   * @param expiresAt When the token expires, the same as its `exp` claim.
   * @param client Where the request comes from, which may have changed since the sign-in.
   */
  async addToken(userId: number, sessionId: number, token: string, expiresAt: Date, client: ClientInfo): Promise<void> {
    await this._userTokenRepository.insert({ userId, sessionId, tokenHash: hashToken(token), expiresAt })
    await this._userSessionRepository.update({ id: sessionId }, { ...clientColumns(client), lastUsedAt: new Date(), expiresAt })
  }

  /**
   * Marks a stored refresh token as used, so it can be swapped once.
   * The update is atomic: without a grace period, of two requests racing with the same token, only one
   * gets the session.
   *
   * With a grace period, the token still works for that long after its first use: two tabs refreshing
   * together, or a retry after a lost answer, are not a theft. The first use is kept, so using the
   * token again doesn't extend the period.
   *
   * Past it, a token used again was most likely stolen: the thief or the user already swapped it. Its
   * session is then deleted, so both must sign in again on that device; the others aren't concerned.
   *
   * @param token The refresh token in clear.
   * @param grace How long after its first use the token still works, in seconds; `0` for strictly once.
   * @returns The user and the session the token belongs to; `null` if the token isn't stored (signed
   * out, expired and deleted, or never given) or was already used, past the grace period.
   */
  async consumeToken(token: string, grace: number): Promise<{ userId: number; sessionId: number } | null> {
    const tokenHash = hashToken(token)
    const usable = grace > 0 ? '(used_at IS NULL OR used_at > now() - make_interval(secs => :grace))' : 'used_at IS NULL'
    const { raw } = await this._userTokenRepository
      .createQueryBuilder()
      .update()
      .set({ usedAt: () => 'coalesce(used_at, now())' })
      .where(`token_hash = :tokenHash AND ${usable}`, { tokenHash, grace })
      .returning(['userId', 'sessionId'])
      .execute()
    const [consumed] = raw as { user_id: number; session_id: number }[]
    if (consumed) return { userId: consumed.user_id, sessionId: consumed.session_id }

    const reused = await this._userTokenRepository.findOneBy({ tokenHash })
    if (reused) await this._userSessionRepository.delete({ id: reused.sessionId })
    return null
  }

  //#endregion

  //#region Login attempts

  /**
   * Counts a sign-in about to be tried on an address, and says whether it may go on.
   * Counted before the password is checked, in one atomic statement, so requests sent all at once can't
   * slip past the limit. The count starts again {@link LOGIN_ATTEMPTS_WINDOW} after its first attempt;
   * attempts refused in between don't extend it. The address needs no account.
   *
   * @param email The email, already trimmed and lowercased by validation.
   * @returns `true` if the password may be checked; `false` once {@link LOGIN_ATTEMPTS_MAX} were tried.
   */
  async claimLoginAttempt(email: string): Promise<boolean> {
    const [attempt] = await this._loginAttemptRepository.query<{ count: number }[]>(
      `INSERT INTO login_attempts AS a (email, count, expires_at)
      VALUES ($1, 1, now() + make_interval(secs => $2))
      ON CONFLICT (email) DO UPDATE SET
        count = CASE WHEN a.expires_at <= now() THEN 1 ELSE a.count + 1 END,
        expires_at = CASE WHEN a.expires_at <= now() THEN excluded.expires_at ELSE a.expires_at END,
        updated_at = now()
      RETURNING count`,
      [email, LOGIN_ATTEMPTS_WINDOW]
    )
    return attempt!.count <= LOGIN_ATTEMPTS_MAX
  }

  /**
   * Forgets the sign-ins tried on an address, once its owner proved who they are (the right password, or
   * a reset link).
   *
   * @param email The address.
   */
  async clearLoginAttempts(email: string): Promise<void> {
    await this._loginAttemptRepository.delete({ email })
  }

  /**
   * Deletes the counts that have expired, of every address.
   */
  async deleteExpiredLoginAttempts(): Promise<void> {
    await this._loginAttemptRepository.delete({ expiresAt: LessThan(new Date()) })
  }

  //#endregion

  //#region Helpers (collapsed)

  /**
   * Whether an account holds a phone number: a client's, or any verified one.
   *
   * @param manager The transaction, or the default manager.
   * @param phone The number.
   * @returns `true` if one does; `false` if none does, or only a placeholder or other accounts not verified yet.
   */
  private _isPhoneTaken(manager: EntityManager, phone: string): Promise<boolean> {
    return manager.existsBy(UserEntity, [
      { phone, role: 'client', email: Not(IsNull()) },
      { phone, emailVerifiedAt: Not(IsNull()) },
    ])
  }

  /**
   * Marks an account's address as verified, in memory: save the user to keep it.
   * From then on it holds its phone number, and has the bookings businesses made for it; a client's
   * already did. If another account held the number first, this one loses it.
   *
   * @param manager The transaction.
   * @param user The account, not verified yet.
   */
  private async _markVerified(manager: EntityManager, user: UserEntity): Promise<void> {
    user.emailVerifiedAt = new Date()
    if (!user.phone || user.role === 'client') return
    if (await this._isPhoneTaken(manager, user.phone)) user.phone = null
    else await this._takeOverPlaceholder(manager, user.id, user.phone)
  }

  /**
   * Gives an account the bookings of the placeholder with a phone number, and deletes the placeholder.
   * Nothing happens if there is none. Nobody checks that the number is the user's: only placeholders can
   * be taken over, never an account someone uses.
   *
   * @param manager The transaction.
   * @param userId The account's id.
   * @param phone The number.
   */
  private async _takeOverPlaceholder(manager: EntityManager, userId: number, phone: string): Promise<void> {
    // Locked first: a booking being made for it is waited for, and moved too.
    const placeholder = await manager.findOne(UserEntity, { where: { phone, email: IsNull() }, lock: { mode: 'pessimistic_write' } })
    if (!placeholder) return
    await manager.update(BookingEntity, { customerId: placeholder.id }, { customerId: userId })
    // Blocked with the placeholder, they stay so.
    await manager.query('INSERT INTO blocked_customers (business_id, customer_id) SELECT business_id, $2 FROM blocked_customers WHERE customer_id = $1 ON CONFLICT DO NOTHING', [placeholder.id, userId])
    await manager.delete(UserEntity, { id: placeholder.id })
  }

  /**
   * Deletes a business and all it has, or hides it if it has bookings, for them only.
   *
   * @param manager The transaction.
   * @param businessId The business's id.
   */
  private async _removeBusiness(manager: EntityManager, businessId: number): Promise<void> {
    if (!(await manager.existsBy(BookingEntity, { businessId }))) {
      await manager.delete(BusinessEntity, { id: businessId })
      return
    }
    await manager.delete(AvailabilityEntity, { businessId })
    await manager.delete(BlockedCustomerEntity, { businessId })
    await manager.softDelete(ServiceEntity, { businessId })
    await manager.softDelete(ResourceEntity, { businessId })
    // The files go with the next `PicturesTasks`, once nothing has their address.
    await manager.delete(BusinessPhotoEntity, { businessId })
    await manager.update(BusinessEntity, { id: businessId }, { logoUrl: null })
    await manager.softDelete(BusinessEntity, { id: businessId })
  }

  /**
   * Takes people off the staff of businesses. Their places are hidden, for the bookings they had.
   *
   * @param manager The transaction.
   * @param staffIds Their places.
   */
  private async _removePlaces(manager: EntityManager, staffIds: number[]): Promise<void> {
    await manager.delete(AvailabilityEntity, { staffId: In(staffIds) })
    await manager.query('DELETE FROM services_staff WHERE staff_id = ANY($1)', [staffIds])
    await manager.softDelete(StaffEntity, { id: In(staffIds) })
  }

  /**
   * A user with their password hash, which isn't loaded by default (`select: false`).
   *
   * @param id The user's id.
   * @returns The entity, password included, or `null` if there is none.
   */
  private _withPassword(id: number): Promise<UserEntity | null> {
    return this._userRepository.createQueryBuilder('u').addSelect('u.password').where('u.id = :id', { id }).getOne()
  }

  /**
   * Records an email of some kind as sent now, unless the last one is more recent than the cooldown.
   * One atomic update, so of two requests racing for the same user, only one wins.
   *
   * @param id The user's id.
   * @param column The column that keeps when this kind of email was last sent.
   * @param cooldown The least time between two emails, in seconds.
   * @param condition SQL the user must also match, e.g. `email_verified_at IS NULL`.
   * @returns `true` if the email may be sent.
   */
  private async _claimEmail(id: number, column: 'verification_email_sent_at' | 'password_reset_email_sent_at', cooldown: number, condition: string): Promise<boolean> {
    const { affected } = await this._userRepository
      .createQueryBuilder()
      .update()
      .set({ [column === 'verification_email_sent_at' ? 'verificationEmailSentAt' : 'passwordResetEmailSentAt']: new Date() })
      .where(`id = :id AND ${condition}`, { id })
      .andWhere(`(${column} IS NULL OR ${column} <= :since)`, { since: new Date(Date.now() - cooldown * 1000) })
      .execute()
    return Boolean(affected)
  }

  //#endregion
}

//#region Constants

/**
 * How many sign-ins may be tried on one address per {@link LOGIN_ATTEMPTS_WINDOW}, from any IP address.
 * High enough for someone who hesitates between passwords, far too low to guess one.
 */
export const LOGIN_ATTEMPTS_MAX = 10

/**
 * How long sign-ins tried on an address are counted together, in seconds, from the first one.
 */
export const LOGIN_ATTEMPTS_WINDOW = 15 * 60

//#endregion

//#region Hashing and columns (collapsed)

/**
 * The session columns for where a request comes from.
 * The user agent is cut to 512 characters, so a huge header can't bloat the table.
 *
 * @param client Where the request comes from.
 * @returns The `user_agent` and `ip` values to store.
 */
const clientColumns = ({ userAgent, ip }: ClientInfo) => ({ userAgent: userAgent?.slice(0, 512) ?? null, ip })

/**
 * How a refresh token is stored and looked up: its SHA-256, in hex.
 * A fast hash is enough here, unlike for passwords: a signed JWT is long and random, so it can't be
 * guessed from its hash.
 *
 * @param token The refresh token in clear.
 * @returns The 64-character hex digest stored in `user_tokens.token_hash`.
 */
export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex')

/**
 * A short fingerprint of a password hash, carried by password reset tokens.
 * It changes whenever the password does, so a reset token works once and older ones stop working.
 * It reveals nothing usable: 16 hex characters of the SHA-256 of an argon2id hash.
 *
 * @param hash The stored password hash, or `null` for an account without a password.
 * @returns The stamp.
 */
const passwordStamp = (hash: string | null) =>
  createHash('sha256')
    .update(hash ?? '')
    .digest('hex')
    .slice(0, 16)

/**
 * Cache of {@link timingHash}.
 * Created on first use, then shared by every call.
 */
let timingHashPromise: Promise<string> | undefined

/**
 * An argon2id hash of a random value, checked against when the email is unknown.
 * It makes {@link UsersService#checkPassword} take as long as for a real account. Made once, the
 * first time it's needed, so startup doesn't pay for it.
 *
 * @returns The hash, the same on every call.
 */
const timingHash = () => (timingHashPromise ??= Bun.password.hash(crypto.randomUUID(), { algorithm: 'argon2id' }))

//#endregion
