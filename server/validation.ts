import { ObjectId } from 'mongodb'
import { AppError } from './errors.ts'

export function id(value: string | string[]) {
  if (typeof value !== 'string' || !ObjectId.isValid(value)) throw new AppError(400, 'Invalid ID.')
  return new ObjectId(value)
}

export function text(value: unknown, label: string) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > 150) {
    throw new AppError(400, label + ' must have 1 to 150 characters.')
  }
  return value.trim()
}

export const seatLimit = 1_000_000

export function count(value: unknown, field: string, min = 1) {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > seatLimit) {
    throw new AppError(400, field + ' must be a whole number from ' + min + ' to ' + seatLimit + '.')
  }
  return value
}

export function paise(value: unknown) {
  if (typeof value !== 'number' || value < 0 || value > 10_000_000 || !/^\d+(\.\d{1,2})?$/.test(String(value))) {
    throw new AppError(400, 'Price must be between ₹0 and ₹10,000,000 with at most two decimal places.')
  }
  return Math.round(value * 100)
}

// Date-only bounds refer to full UTC days. Exact timestamps must include an offset.
export function date(value: unknown, bound?: 'from' | 'to') {
  const raw = text(value, 'Date')
  const day = raw.slice(0, 10)
  const dayOnly = raw.length === 10 && bound
  const format = /^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?(Z|[+-]\d\d:\d\d)$/
  const result = new Date(raw)
  if ((!dayOnly && !format.test(raw)) || !Number.isFinite(result.getTime()) ||
      !/^\d{4}-\d\d-\d\d$/.test(day) || new Date(day).toISOString().slice(0, 10) !== day) {
    throw new AppError(400, 'Use a valid ISO date and time with a time zone.')
  }
  if (dayOnly && bound === 'to') result.setUTCHours(23, 59, 59, 999)
  return result
}
