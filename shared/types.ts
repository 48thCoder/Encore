export interface User {
  id: string
  name: string
  email: string
  role: 'user' | 'admin'
}

export interface Session {
  token: string
  user: User
}

export interface TicketEvent {
  id: string
  name: string
  venue: string
  category: string
  eventCode: string
  startsAt: string
  ticketPrice: number
  seatsAvailable: number
}

export interface Booking {
  id: string
  event: TicketEvent
  tickets: number
  unitPrice: number
  totalPrice: number
  bookedAt: string
  status: 'confirmed' | 'cancelled'
}
