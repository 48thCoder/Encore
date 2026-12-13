import { Router, type RequestHandler } from 'express'
import type { Db, Filter, WithId } from 'mongodb'
import type { TicketEvent } from '../shared/types.ts'
import { AppError } from './errors.ts'
import { count, date, id, paise, seatLimit, text } from './validation.ts'

export type EventRecord = Omit<TicketEvent, 'id' | 'ticketPrice' | 'startsAt'> & {
  pricePaise: number
  startsAt: Date
  archived?: boolean
}

export function publicEvent(event: WithId<EventRecord>): TicketEvent {
  const { _id, pricePaise, startsAt, archived, ...details } = event
  return { ...details, startsAt: startsAt.toISOString(), id: _id.toHexString(), ticketPrice: pricePaise / 100 }
}

function details(input: Record<string, unknown> = {}, partial = false) {
  const fields: Partial<EventRecord> = {}
  for (const key of ['name', 'category', 'venue', 'eventCode'] as const) {
    if (partial && !(key in input)) continue
    const value = text(input[key], key)
    fields[key] = key === 'eventCode' ? value.toUpperCase() : value
  }
  if (!partial || 'startsAt' in input) fields.startsAt = date(input.startsAt)
  if (!partial || 'ticketPrice' in input) fields.pricePaise = paise(input.ticketPrice)
  if (!partial || 'seatsAvailable' in input) fields.seatsAvailable = count(input.seatsAvailable, 'Available seats', 0)
  if (!Object.keys(fields).length) throw new AppError(400, 'No event details supplied.')
  return fields
}

function priceFilter(value: unknown) {
  if (value === undefined) return undefined
  if (typeof value !== 'string' || !/^\d+(\.\d{1,2})?$/.test(value)) throw new AppError(400, 'Invalid price filter.')
  return paise(Number(value))
}

function search(query: Record<string, unknown>, now: number) {
  const from = query.from === undefined ? undefined : date(query.from, 'from')
  const to = query.to === undefined ? undefined : date(query.to, 'to')
  const min = priceFilter(query.minPrice)
  const max = priceFilter(query.maxPrice)
  if ((from && to && from > to) || (min !== undefined && max !== undefined && min > max)) {
    throw new AppError(400, 'The lower bound cannot exceed the upper bound.')
  }
  const filter: Filter<EventRecord> = {
    archived: { $ne: true },
    startsAt: { $gt: new Date(now), ...(from && { $gte: from }), ...(to && { $lte: to }) }
  }
  if (min !== undefined || max !== undefined) {
    filter.pricePaise = { ...(min !== undefined && { $gte: min }), ...(max !== undefined && { $lte: max }) }
  }
  for (const key of ['name', 'venue', 'category'] as const) {
    if (query[key] === undefined) continue
    const literal = text(query[key], key).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    filter[key] = new RegExp(key === 'category' ? '^' + literal + '$' : literal, 'i')
  }
  return filter
}

const admin: RequestHandler = (_req, res, next) => {
  if (res.locals.user.role !== 'admin') throw new AppError(403, 'Administrator access required.')
  next()
}

export function events(db: Db, now: () => number) {
  const router = Router()
  const events = db.collection<EventRecord>('events')
  const active = (key: string | string[]) => ({ _id: id(key), archived: { $ne: true } })

  router.get(['/', '/search'], async (req, res) => {
    const rows = await events.find(search(req.query, now())).sort({ startsAt: 1, _id: 1 }).toArray()
    res.json(rows.map(publicEvent))
  })

  router.post('/', admin, async (req, res) => {
    const event = details(req.body) as EventRecord
    const { insertedId } = await events.insertOne(event)
    res.status(201).json(publicEvent({ ...event, _id: insertedId }))
  })

  router.put('/:id', admin, async (req, res) => {
    const event = await events.findOneAndUpdate(active(req.params.id), { $set: details(req.body, true) },
      { returnDocument: 'after' })
    if (!event) throw new AppError(404, 'Event not found.')
    res.json(publicEvent(event))
  })

  router.post('/:id/add-seats', admin, async (req, res) => {
    const seats = count(req.body?.seats, 'Seats')
    const filter = active(req.params.id)
    const event = await events.findOneAndUpdate({ ...filter, seatsAvailable: { $lte: seatLimit - seats } },
      { $inc: { seatsAvailable: seats } }, { returnDocument: 'after' })
    if (!event) {
      if (!await events.findOne(filter)) throw new AppError(404, 'Event not found.')
      throw new AppError(400, 'This would exceed the seat limit.')
    }
    res.json(publicEvent(event))
  })

  router.delete('/:id', admin, async (req, res) => {
    // Keep the event for the booking history and reserve its unique code.
    const result = await events.updateOne(active(req.params.id), { $set: { archived: true } })
    if (!result.matchedCount) throw new AppError(404, 'Event not found.')
    res.json({ deleted: true })
  })
  return router
}
