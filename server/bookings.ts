import { Router } from 'express'
import type { ClientSession, Db, ObjectId, WithId } from 'mongodb'
import type { Booking } from '../shared/types.ts'
import { AppError } from './errors.ts'
import { publicEvent, type EventRecord } from './events.ts'
import { count, id } from './validation.ts'

interface Reservation {
  userId: ObjectId
  eventId: ObjectId
  bookedAt: Date
  tickets: number
  unitPaise: number
  totalPaise: number
  status: Booking['status']
}

function receipt(order: WithId<Reservation>, event: WithId<EventRecord>): Booking {
  return {
    id: order._id.toHexString(), event: publicEvent(event),
    tickets: order.tickets, status: order.status, bookedAt: order.bookedAt.toISOString(),
    unitPrice: order.unitPaise / 100, totalPrice: order.totalPaise / 100
  }
}

export function bookings(db: Db, now: () => number) {
  const router = Router()
  const events = db.collection<EventRecord>('events')
  const orders = db.collection<Reservation>('bookings')

  const transact = (change: (session: ClientSession) => Promise<Booking>) =>
    db.client.withSession(session => session.withTransaction(() => change(session)))

  router.post('/events/:id/book', async (req, res) => {
    const eventId = id(req.params.id)
    const tickets = count(req.body?.tickets, 'Tickets')
    // MongoDB retries conflicting transactions. Read the time, price and stock on every attempt.
    const booking = await transact(async session => {
      const event = await events.findOne({ _id: eventId, archived: { $ne: true } }, { session })
      if (!event) throw new AppError(404, 'Event not found.')
      const bookedAt = new Date(now())
      if (event.startsAt <= bookedAt) throw new AppError(409, 'This event has already started.')
      if (tickets > event.seatsAvailable) throw new AppError(409, 'Not enough seats available.')
      await events.updateOne({ _id: eventId }, { $inc: { seatsAvailable: -tickets } }, { session })
      const order: Reservation = {
        userId: res.locals.user._id, eventId, bookedAt, tickets, status: 'confirmed',
        unitPaise: event.pricePaise, totalPaise: event.pricePaise * tickets
      }
      const { insertedId } = await orders.insertOne(order, { session })
      return receipt({ ...order, _id: insertedId }, { ...event, seatsAvailable: event.seatsAvailable - tickets })
    })
    res.status(201).json(booking)
  })

  router.get('/bookings/me', async (_req, res) => {
    const rows = await orders.aggregate<WithId<Reservation> & { event: WithId<EventRecord> }>([
      { $match: { userId: res.locals.user._id } },
      { $sort: { bookedAt: -1, _id: -1 } },
      { $lookup: { from: 'events', localField: 'eventId', foreignField: '_id', as: 'event' } },
      { $unwind: '$event' }
    ]).toArray()
    res.json(rows.map(row => receipt(row, row.event)))
  })

  router.post('/bookings/:id/cancel', async (req, res) => {
    const _id = id(req.params.id)
    const booking = await transact(async session => {
      const order = await orders.findOne({ _id }, { session })
      if (!order) throw new AppError(404, 'Booking not found.')
      if (!order.userId.equals(res.locals.user._id)) throw new AppError(403, 'You can only cancel your own bookings.')
      if (order.status !== 'confirmed') throw new AppError(409, 'This booking is already cancelled.')
      const event = await events.findOneAndUpdate(
        { _id: order.eventId, startsAt: { $gt: new Date(now()) } },
        { $inc: { seatsAvailable: order.tickets } }, { session, returnDocument: 'after' }
      )
      if (!event) throw new AppError(409, 'Cancellation closes when the event starts.')
      await orders.updateOne({ _id }, { $set: { status: 'cancelled' } }, { session })
      return receipt({ ...order, status: 'cancelled' }, event)
    })
    res.json(booking)
  })

  return router
}
