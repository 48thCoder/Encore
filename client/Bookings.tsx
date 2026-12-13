import { useState, type FormEvent } from 'react'
import { Minus, Plus, Ticket } from 'lucide-react'
import type { Booking, TicketEvent } from '../shared/types'
import { api, art, Details, Dialog, price } from './common'

interface Actions {
  now: number
  refresh: (notice: string) => void
}

export function BookingDialog({ event, close, now, refresh, cancel }: Actions & {
  event: TicketEvent, close: () => void, cancel?: Booking
}) {
  const [tickets, setTickets] = useState(1)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const started = Date.parse(event.startsAt) <= now

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    try {
      if (cancel) await api('/bookings/' + cancel.id + '/cancel', 'POST')
      else await api('/events/' + event.id + '/book', 'POST', { tickets })
      close()
      refresh(cancel ? 'Booking cancelled.' : 'Booking confirmed. View your tickets in My bookings.')
    } catch (err) {
      setBusy(false)
      setError((err as Error).message)
      refresh('')
    }
  }

  return <Dialog title={cancel ? 'Cancel booking?' : 'Book tickets'} close={() => { if (!busy) close() }}>
    <form onSubmit={submit}>
      <img src={art(event)} className="mb-5 h-36 w-full rounded-xl object-cover" alt=""/>
      <h3 className="mb-2 text-xl font-bold">{event.name}</h3>
      <Details event={event}/>
      {cancel ? <p className="my-6">Your {cancel.tickets === 1 ? 'ticket' : cancel.tickets + ' tickets'} will be released. This cannot be undone.</p> : <>
        <div className="my-6 flex items-center justify-between border-y border-[#e8e5df] py-5">
          <div><strong>Tickets</strong><p className="text-sm text-[#68686e]">{price(event.ticketPrice)} each · {event.seatsAvailable} left</p></div>
          <div className="flex items-center">
            <button type="button" aria-label="Decrease tickets" className="icon-button" disabled={tickets <= 1} onClick={() => setTickets(tickets - 1)}><Minus size={17}/></button>
            <input type="number" aria-label="Tickets" value={tickets || ''} min={1} max={event.seatsAvailable} required
              onChange={e => setTickets(Number(e.target.value))} className="count"/>
            <button type="button" aria-label="Increase tickets" className="icon-button" disabled={tickets >= event.seatsAvailable} onClick={() => setTickets(tickets + 1)}><Plus size={17}/></button>
          </div>
        </div>
        <p className="mb-6 flex justify-between text-xl font-bold">Total <span>{price(Math.round(event.ticketPrice * 100) * tickets / 100)}</span></p>
      </>}
      {(started || error) && <p className="error mb-4" role="alert">{started ? 'This event has started.' : error}</p>}
      <button disabled={started || busy || (!cancel && !event.seatsAvailable)} className={'w-full ' + (cancel ? 'danger' : 'primary')}>
        {busy ? 'Please wait…' : cancel ? 'Cancel booking' : 'Confirm booking'}
      </button>
    </form>
  </Dialog>
}

export function Bookings({ bookings, now, refresh, discover }: Actions & { bookings: Booking[], discover: () => void }) {
  const [cancel, setCancel] = useState<Booking | null>(null)
  return <>
    <h1 className="page-title mb-7">My bookings</h1>
    {!bookings.length && <div className="empty">
      <Ticket className="mx-auto mb-3" size={36}/>No tickets booked yet.
      <button className="primary mx-auto mt-5" onClick={discover}>Discover events</button>
    </div>}
    {bookings.map(b => <article className="ticket" key={b.id}>
      <img src={art(b.event)} alt=""/>
      <div className="min-w-0 grow">
        <div className="mb-2 flex flex-wrap items-center gap-3">
          <h2 className="text-2xl font-bold tracking-tight">{b.event.name}</h2>
          <span className={'status ' + b.status}>{b.status === 'confirmed' ? 'Confirmed' : 'Cancelled'}</span>
        </div>
        <Details event={b.event}/>
        <p className="mt-4 text-sm text-[#68686e]">Booked {new Date(b.bookedAt).toLocaleDateString('en-GB', { dateStyle: 'medium' })} · {b.event.eventCode}</p>
      </div>
      <div className="ticket-end">
        <div><strong className="text-xl">{price(b.totalPrice)}</strong>
          <p className="text-sm">{b.tickets} {b.tickets === 1 ? 'ticket' : 'tickets'}</p></div>
        {b.status === 'confirmed' && Date.parse(b.event.startsAt) > now &&
          <button className="secondary text-[#b72b1b]" onClick={() => setCancel(b)}>Cancel</button>}
      </div>
    </article>)}
    {cancel && <BookingDialog event={cancel.event} close={() => setCancel(null)} cancel={cancel} refresh={refresh} now={now}/>}
  </>
}
