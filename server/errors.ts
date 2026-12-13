import type { ErrorRequestHandler } from 'express'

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
  } else if (error.status === 400 || error.status === 413) {
    res.status(error.status).json({ error: 'Invalid or oversized JSON body.' })
  } else {
    console.error(error)
    res.status(500).json({ error: 'Unable to complete your request.' })
  }
}
