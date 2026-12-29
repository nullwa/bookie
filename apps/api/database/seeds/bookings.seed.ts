import type { EntityManager } from 'typeorm'

import { weekdayOf, zonedInstant } from '@bookie/kit'

import { BookingEntity } from '@/modules/bookings/entities/booking.entity'
import type { BusinessEntity } from '@/modules/businesses/entities/business.entity'
import { ResourceEntity } from '@/modules/resources/entities/resource.entity'
import type { ServiceEntity } from '@/modules/services/entities/service.entity'
import type { StaffEntity } from '@/modules/staff/entities/staff.entity'
import { UserEntity } from '@/modules/users/entities/user.entity'

/**
 * Books every member of each seeded business once a day, or every table of the restaurant and every room of
 * the spa with one of its masseurs, on weekdays of last week and of the week after next.
 * The first client (`client@bookie.test`) has the first booking of each business. The last customer of
 * each business is a placeholder: sign up with `+21620000001`, `+21620000002`... to get its bookings.
 * Some bookings are cancelled, some past ones are no-shows, some still pending, and some wait for anyone to take them.
 *
 * @param manager The transaction to write through.
 * @param businesses The seeded businesses.
 * @param staff Everyone who works for them.
 * @param services Their services, with who performs each.
 * @param clients The seeded clients.
 */
export async function seedBookings(manager: EntityManager, businesses: BusinessEntity[], staff: StaffEntity[], services: ServiceEntity[], clients: UserEntity[]): Promise<void> {
  const dateIn = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10)
  const dates = [-7, -6, -5, -4, 10, 11, 12, 13].map(dateIn).filter((date) => weekdayOf(date) <= 5)

  for (const [index, { id: businessId, timezone, currency }] of businesses.entries()) {
    const placeholder = await manager.save(manager.create(UserEntity, { firstName: 'Walk-in', lastName: `Customer ${index + 1}`, phone: `+2162000000${index + 1}` }))
    const customers = [clients[0]!, ...clients.slice(1 + index * 3, 4 + index * 3), placeholder]
    const team = staff.filter((member) => member.businessId === businessId)

    const resources = await manager.find(ResourceEntity, { where: { businessId }, order: { id: 'ASC' } })
    const offered = services.filter((service) => service.businessId === businessId && service.isActive)
    const table = offered.find((service) => !service.needsStaff())
    const massage = offered.find((service) => service.needsBoth)
    const places = table
      ? resources.map((resource) => ({ service: table, resource, member: null }))
      : team.map((member) => {
          const room = resources[massage?.staff.findIndex(({ id }) => id === member.id) ?? -1]
          return { service: room ? massage! : offered.find((service) => !service.needsBoth && service.staff.some(({ id }) => id === member.id))!, resource: room ?? null, member }
        })
    const bookings = dates.flatMap((date) => places.map((place) => ({ date, ...place }))).map(({ date, service, member, resource }, position) => {
      // Mornings in one business, afternoons in the next: an owner may have both.
      const startsAt = zonedInstant(date, (index % 2 ? 14 : 10) * 60, timezone)
      const isPending = position % 4 === 1 && startsAt.getTime() > Date.now()
      return manager.create(BookingEntity, {
        businessId,
        serviceId: service.id,
        staffId: member?.id ?? null,
        resourceId: resource?.id ?? null,
        guests: resource && Math.max(1, resource.capacity - (position % 2)),
        price: service.price,
        currency,
        isAssigned: service.staff.length <= 1 || position % 4 !== 1 || startsAt.getTime() < Date.now(),
        customerId: customers[position % customers.length]!.id,
        startsAt,
        endsAt: new Date(startsAt.getTime() + service.duration * 60_000),
        confirmedAt: isPending ? null : new Date(Math.min(Date.now(), startsAt.getTime())),
        // Never due, for the same reason as the email below.
        confirmationRemindedAt: startsAt,
        unconfirmedEmailSentAt: new Date(),
        reminderEmailSentAt: new Date(),
        note: position % 6 === 0 ? 'First visit, a bit early if possible.' : null,
        cancelledBy: position % 7 === 6 ? 'customer' : null,
        cancelledAt: position % 7 === 6 ? new Date(Math.min(Date.now(), startsAt.getTime())) : null,
        came: position % 5 === 2 && startsAt.getTime() < Date.now() ? false : null,
        // Fake addresses aren't emailed; whoever signs up with a placeholder's number is.
        confirmationEmailSentAt: position % customers.length === customers.length - 1 ? null : new Date(),
      })
    })
    await manager.save(bookings)
  }
}
