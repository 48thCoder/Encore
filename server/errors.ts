import type { ErrorRequestHandler } from 'express'
import { MongoServerError } from 'mongodb'

export class AppError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export const handleError: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error instanceof AppError) {
    res.status(error.status).json({ error: error.message })
  } else if (error instanceof MongoServerError && error.code === 11000 && error.keyPattern?.eventCode) {
    res.status(409).json({ error: 'This event code is already in use.' })
  } else if (error.status === 400 || error.status === 413) {
    res.status(error.status).json({ error: 'Invalid or oversized JSON body.' })
  } else {
    console.error(error)
    res.status(500).json({ error: 'Unable to complete your request.' })
  }
}
