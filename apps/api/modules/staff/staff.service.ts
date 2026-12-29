import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { IsNull, MoreThan, Repository } from 'typeorm'
import type { EntityManager } from 'typeorm'

import { ROLE_ABILITIES, staffEmail } from '@bookie/kit'
import type { AuthUser, Business, BusinessRole, CreateStaffDto, Staff, StaffRole, StaffWithBookings, Workplace } from '@bookie/kit'

import { ApiException } from '@/common/exceptions/api.exception'
import { bookingsToCome, lockTeam, moveUntaken } from '@/common/utils/calendar.util'
import { BookingEntity } from '@/modules/bookings/entities/booking.entity'
import { BusinessEntity } from '@/modules/businesses/entities/business.entity'
import { StaffEntity } from '@/modules/staff/entities/staff.entity'
import { LoginAttemptEntity } from '@/modules/users/entities/login-attempt.entity'
import { UserSessionEntity } from '@/modules/users/entities/user-session.entity'
import { UserEntity } from '@/modules/users/entities/user.entity'
import { UsersService } from '@/modules/users/users.service'

/**
 * The people who work for a business (`staff`), its owner included.
 * The accounts of its managers and staff belong to the business: it creates them, resets their passwords, deactivates and deletes
 * them. Their addresses have no inbox ({@link staffEmail}), so nothing is emailed to them.
 *
 * A business is only visible to its owner and its staff: to anyone else it answers `NOT_FOUND`.
 */
@Injectable()
export class StaffService {
  constructor(
    @InjectRepository(StaffEntity) private readonly _staffRepository: Repository<StaffEntity>,
    private readonly _usersService: UsersService
  ) {}

  //#region Staff

  /**
   * Creates the account of someone who works for a business. They can sign in at once.
   * Their address is made from the username and the business's slug. There is no inbox to verify, so it's
   * marked verified. The entity hashes the password and gives the role's abilities.
   *
   * @param me The signed-in user, its owner or someone there with the `staff:mod` ability.
   * @param dto The new account and its business, already validated by `createStaffSchema`.
   * @returns The person, with the address they sign in with.
   * @throws ApiException `NOT_FOUND` (404) if there is no such business, or the user isn't part of it.
   * @throws ApiException `FORBIDDEN` (403) for anyone but the owner creating a manager.
   * @throws QueryFailedError when the username is taken in this business; the exception filter answers it
   * as `EMAIL_ALREADY_USED`.
   */
  create(me: AuthUser, { businessId, username, ...account }: CreateStaffDto): Promise<Staff> {
    return this._staffRepository.manager.transaction(async (manager) => {
      const business = await this._findBusiness(manager, me, businessId)
      this._assertCanManage(me, business, account.role)

      const user = await manager.save(manager.create(UserEntity, { ...account, email: staffEmail(username, business.slug), emailVerifiedAt: new Date() }))
      const staff = await manager.save(manager.create(StaffEntity, { businessId, userId: user.id }))
      staff.user = user
      return staff.to()
    })
  }

  /**
   * A business the user is part of, for the other modules that manage it.
   *
   * @param me The signed-in user.
   * @param businessId The business's id.
   * @returns The business.
   * @throws ApiException `NOT_FOUND` (404) if there is none, or the user isn't part of it.
   */
  async findBusiness(me: AuthUser, businessId: number): Promise<Business> {
    return (await this._findBusiness(this._staffRepository.manager, me, businessId)).to()
  }

  /**
   * A business the user is part of, as {@link StaffService#findBusiness}, without the error.
   * For modules that found the business through one of its records, and answer about the record.
   *
   * @param me The signed-in user.
   * @param businessId The business's id.
   * @returns The business, or `null` if there is none, or the user isn't part of it.
   */
  async findBusinessOrNull(me: AuthUser, businessId: number): Promise<Business | null> {
    return (await this._findBusinessOrNull(this._staffRepository.manager, me, businessId))?.to() ?? null
  }

  /**
   * Checks that someone works for a business, for the other modules that keep something about them.
   *
   * @param businessId The business's id, which the user is part of.
   * @param staffId The person's place in it.
   * @throws ApiException `NOT_FOUND` (404) if they don't.
   */
  async assertWorksFor(businessId: number, staffId: number): Promise<void> {
    if (!(await this._staffRepository.existsBy({ id: staffId, businessId }))) throw new ApiException('NOT_FOUND', 'This staff member does not exist.')
  }

  /**
   * Lists the people who work for a business, in the order they were added: its owner first.
   *
   * @param me The signed-in user, its owner or one of its staff.
   * @param businessId The business's id.
   * @returns The staff.
   * @throws ApiException `NOT_FOUND` (404) if there is no such business, or the user isn't part of it.
   */
  async list(me: AuthUser, businessId: number): Promise<Staff[]> {
    await this._findBusiness(this._staffRepository.manager, me, businessId)
    const staff = await this._staffRepository.find({ where: { businessId }, relations: { user: true }, order: { id: 'ASC' } })
    return staff.map((member) => member.to())
  }

  /**
   * Gives someone who works for a business another role, and that role's abilities.
   * It applies at once, on their next request.
   *
   * @param me The signed-in owner.
   * @param staffId The person's place in the business.
   * @param role The new role.
   * @returns The person, with the new role.
   * @throws ApiException `NOT_FOUND` (404) if nobody has this id, or not in a business of the owner.
   * @throws ApiException `FORBIDDEN` (403) on the owner's own account.
   */
  setRole(me: AuthUser, staffId: number, role: StaffRole): Promise<Staff> {
    return this._change(me, staffId, async (manager, user) => {
      await manager.update(UserEntity, { id: user.id }, { role, abilities: [...ROLE_ABILITIES[role]] })
    })
  }

  /**
   * Gives someone who works for a business a new password, e.g. once they forgot theirs.
   * They are signed out everywhere, and the sign-ins tried on their address are forgotten.
   *
   * @param me The signed-in user, its owner or someone there with the `staff:mod` ability.
   * @param staffId The person's place in the business.
   * @param password The new password in clear.
   * @returns The person.
   * @throws ApiException `NOT_FOUND` (404) if nobody has this id, or the user isn't part of their business.
   * @throws ApiException `FORBIDDEN` (403) on the owner's account, and for anyone but the owner on a
   * manager's.
   */
  resetPassword(me: AuthUser, staffId: number, password: string): Promise<Staff> {
    return this._change(me, staffId, async (manager, user) => {
      user.password = password
      await manager.save(user)
      await manager.delete(UserSessionEntity, { userId: user.id })
      await manager.delete(LoginAttemptEntity, { email: user.email! })
    })
  }

  /**
   * Deactivates the account of someone who works for a business.
   * They are signed out everywhere and can't sign in, but stay in the list. The bookings nobody has taken go to
   * someone else, if there is anyone; their other ones stay, and are given with the answer.
   *
   * @param me The signed-in owner.
   * @param staffId The person's place in the business.
   * @returns The person as they are now, and the bookings to come they still have.
   * @throws ApiException `NOT_FOUND` (404) if nobody has this id, or not in a business of the owner.
   * @throws ApiException `FORBIDDEN` (403) on the owner's own account.
   */
  async deactivate(me: AuthUser, staffId: number): Promise<StaffWithBookings> {
    const staff = await this._change(me, staffId, async (manager, user, businessId) => {
      await manager.update(UserEntity, { id: user.id }, { isActive: false })
      await manager.delete(UserSessionEntity, { userId: user.id })
      await moveUntaken(manager, businessId)
    })
    return { ...staff, bookings: (await bookingsToCome(this._staffRepository.manager, { staffId })).map((booking) => booking.to()) }
  }

  /**
   * Lets someone deactivated sign in and be booked again.
   *
   * @param me The signed-in owner.
   * @param staffId The person's place in the business.
   * @returns The person as they are now.
   * @throws ApiException `NOT_FOUND` (404) if nobody has this id, or not in a business of the owner.
   * @throws ApiException `FORBIDDEN` (403) on the owner's own account.
   */
  reactivate(me: AuthUser, staffId: number): Promise<Staff> {
    return this._change(me, staffId, async (manager, user) => {
      await manager.update(UserEntity, { id: user.id }, { isActive: true })
    })
  }

  /**
   * Deletes the account of someone who works for a business, for good: they are signed out everywhere,
   * and their username is free again. Not while they have bookings to come, or
   * one nobody has taken that only they can perform; past ones are kept, with their name.
   *
   * @param me The signed-in owner.
   * @param staffId The person's place in the business.
   * @throws ApiException `NOT_FOUND` (404) if nobody has this id, or not in a business of the owner.
   * @throws ApiException `FORBIDDEN` (403) on the owner's own account.
   * @throws ApiException `CONFLICT` (409) while they have bookings to come.
   */
  async remove(me: AuthUser, staffId: number): Promise<void> {
    await this._staffRepository.manager.transaction(async (manager) => {
      const { user, businessId } = await this._lockStaff(manager, me, staffId)
      // So that the bookings nobody has taken go to someone else.
      await manager.update(UserEntity, { id: user.id }, { isActive: false })
      await moveUntaken(manager, businessId)
      if (await manager.existsBy(BookingEntity, { staffId, cancelledAt: IsNull(), endsAt: MoreThan(new Date()) })) throw new ApiException('CONFLICT', 'This staff member has bookings to come: move or cancel them first.')
      await this._usersService.erase(manager, [user.id], { keepsNames: true })
    })
  }

  //#endregion

  //#region Own workplace

  /**
   * Where the signed-in user works.
   *
   * @param userId The signed-in manager or staff member.
   * @returns Their place there, and the business.
   * @throws ApiException `NOT_FOUND` (404) if they don't work for a business.
   */
  async findWorkplace(userId: number): Promise<Workplace> {
    const staff = await this._staffRepository.findOne({ where: { userId }, relations: { user: true, business: true } })
    if (!staff) throw new ApiException('NOT_FOUND', "You don't work for a business.")
    return { staff: staff.to(), business: staff.business.to() }
  }

  //#endregion

  //#region Helpers

  /**
   * A business the user is part of: they own it or work for it.
   *
   * @param manager The transaction, or the default manager.
   * @param me The signed-in user.
   * @param businessId The business's id.
   * @returns The business.
   * @throws ApiException `NOT_FOUND` (404) if there is none, or the user isn't part of it.
   */
  private async _findBusiness(manager: EntityManager, me: AuthUser, businessId: number): Promise<BusinessEntity> {
    const business = await this._findBusinessOrNull(manager, me, businessId)
    if (!business) throw new ApiException('NOT_FOUND', 'This business does not exist.')
    return business
  }

  /**
   * A business the user is part of, as {@link StaffService#_findBusiness}, without the error.
   *
   * @param manager The transaction, or the default manager.
   * @param me The signed-in user.
   * @param businessId The business's id.
   * @returns The business, or `null` if there is none, or the user isn't part of it.
   */
  private async _findBusinessOrNull(manager: EntityManager, me: AuthUser, businessId: number): Promise<BusinessEntity | null> {
    const business = await manager.findOneBy(BusinessEntity, { id: businessId })
    if (!business || business.ownerId === me.id) return business
    return (await manager.existsBy(StaffEntity, { businessId, userId: me.id })) ? business : null
  }

  /**
   * Someone's place in a business the user is part of, with their account, locked until the transaction ends.
   * So is the calendar of the business ({@link lockTeam}).
   * Someone in another business answers exactly as an id nobody has, so ids tell nothing.
   *
   * @param manager The transaction.
   * @param me The signed-in user.
   * @param staffId The person's place in the business.
   * @returns The place, with {@link StaffEntity#user}.
   * @throws ApiException `NOT_FOUND` (404) if there is no such person, or the user isn't part of
   * their business.
   * @throws ApiException `FORBIDDEN` (403) on the owner's account, and for anyone but the owner on a
   * manager's.
   */
  private async _lockStaff(manager: EntityManager, me: AuthUser, staffId: number): Promise<StaffEntity> {
    const place = await manager.findOneBy(StaffEntity, { id: staffId })
    if (place) await lockTeam(manager, place.businessId)
    const staff = await manager.findOne(StaffEntity, { where: { id: staffId }, lock: { mode: 'pessimistic_write' } })
    const business = staff && (await this._findBusinessOrNull(manager, me, staff.businessId))
    if (!business) throw new ApiException('NOT_FOUND', 'This staff member does not exist.')
    staff.user = await manager.findOneOrFail(UserEntity, { where: { id: staff.userId }, lock: { mode: 'pessimistic_write' } })
    this._assertCanManage(me, business, staff.user.role as BusinessRole)
    return staff
  }

  /**
   * Changes the account of someone who works for a business, in one transaction.
   *
   * @param me The signed-in user.
   * @param staffId The person's place in the business.
   * @param change Makes the change, given the transaction, the account and the business's id.
   * @returns The person as they are now.
   * @throws ApiException `NOT_FOUND` (404) or `FORBIDDEN` (403), as {@link StaffService#_lockStaff}.
   */
  private _change(me: AuthUser, staffId: number, change: (manager: EntityManager, user: UserEntity, businessId: number) => Promise<void>): Promise<Staff> {
    return this._staffRepository.manager.transaction(async (manager) => {
      const staff = await this._lockStaff(manager, me, staffId)
      await change(manager, staff.user, staff.businessId)
      staff.user = await manager.findOneByOrFail(UserEntity, { id: staff.userId })
      return staff.to()
    })
  }

  /**
   * Checks that the user may handle accounts of a role: managers' are for the owner only, and the
   * owner's own isn't the business's to change (`/auth` and `/users` do).
   *
   * @param me The signed-in user.
   * @param business The business.
   * @param role The role of the account.
   * @throws ApiException `FORBIDDEN` (403) for the `owner` role, and for anyone but the owner and the `manager` role.
   */
  private _assertCanManage(me: AuthUser, business: BusinessEntity, role: BusinessRole): void {
    if (role === 'owner') throw new ApiException('FORBIDDEN', "The owner's account can't be changed here.")
    if (role === 'manager' && business.ownerId !== me.id) throw new ApiException('FORBIDDEN', "Only the owner can handle managers' accounts.")
  }

  //#endregion
}
