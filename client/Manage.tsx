import { useState, type FormEvent } from 'react'
import { Armchair, Pencil, Plus, Trash2 } from 'lucide-react'
import type { TicketEvent } from '../shared/types.ts'
import { api, Dialog, art, when, price } from './common'

type Action = { kind: 'create', event?: undefined } | {
  kind: 'edit' | 'seats' | 'delete'
  event: TicketEvent
}

const labels = {
  create: { title: 'Add event', submit: 'Create event', notice: 'Event added.' },
  edit: { title: 'Edit event', submit: 'Save changes', notice: 'Event updated.' },
  seats: { title: 'Add seats', submit: 'Add seats', notice: 'Seats added.' },
  delete: { title: 'Delete event?', submit: 'Delete event', notice: 'Event deleted.' },
}

function localTime(iso: string) {
  const date = new Date(iso)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

function eventDetails(form: FormData, original?: TicketEvent) {
  const start = String(form.get('startsAt'))
  const fields = {
    name: String(form.get('name')).trim(),
    eventCode: String(form.get('eventCode')).trim().toUpperCase(),
    venue: String(form.get('venue')).trim(),
    category: String(form.get('category')).trim(),
    startsAt: original && start === localTime(original.startsAt) ? original.startsAt : new Date(start).toISOString(),
    ticketPrice: Number(form.get('ticketPrice')),
    seatsAvailable: Number(form.get('seatsAvailable')),
  }
  // Editing the title must not overwrite seats booked while the dialog was open.
  if (!original) return fields
  return Object.fromEntries(Object.entries(fields).filter(([key, value]) =>
    original[key as keyof typeof fields] !== value
  ))
}

function EventFields({ event }: { event?: TicketEvent }) {
  return <div className="grid grid-cols-2 gap-4">
    <label className="field col-span-2">Event name
      <input required maxLength={150} name="name" defaultValue={event?.name} />
    </label>
    <label className="field min-w-0">Event code
      <input required maxLength={150} name="eventCode" className="uppercase" defaultValue={event?.eventCode} />
    </label>
    <label className="field min-w-0">Category
      <input required maxLength={150} name="category" defaultValue={event?.category} />
    </label>
    <label className="field col-span-2">Venue
      <input required maxLength={150} name="venue" defaultValue={event?.venue} />
    </label>
    <label className="field col-span-2 min-w-0">Date and time
      <input required type="datetime-local" name="startsAt" className="min-w-0"
        defaultValue={event && localTime(event.startsAt)} />
    </label>
    <label className="field min-w-0">Ticket price
      <input required type="number" inputMode="decimal" min="0" max="10000000" step="0.01"
        name="ticketPrice" placeholder="₹" defaultValue={event?.ticketPrice} />
    </label>
    <label className="field min-w-0">Available seats
      <input required type="number" inputMode="numeric" min="0" max="1000000" step="1"
        name="seatsAvailable" defaultValue={event?.seatsAvailable} />
    </label>
  </div>
}

type Refresh = (notice: string) => void

function EventDialog({ action, close, refresh }: { action: Action, close: () => void, refresh: Refresh }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const { kind, event } = action
  const label = labels[kind]

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (busy) return
    const form = new FormData(e.currentTarget)
    setBusy(true)
    setError('')
    try {
      if (kind === 'delete') {
        await api('/events/' + event.id, 'DELETE')
      } else if (kind === 'seats') {
        await api('/events/' + event.id + '/add-seats', 'POST', { seats: Number(form.get('seats')) })
      } else if (kind === 'create') {
        await api('/events', 'POST', eventDetails(form))
      } else {
        const changes = eventDetails(form, event)
        if (!Object.keys(changes).length) return close()
        await api('/events/' + event.id, 'PUT', changes)
      }
      close()
      refresh(label.notice)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save your changes. Please try again.')
      setBusy(false)
    }
  }

  return <Dialog title={label.title} close={() => { if (!busy) close() }}>
    <form onSubmit={submit} className="grid gap-5">
      {kind === 'delete' ? (
        <p className="break-words">Remove <strong>{event.name}</strong> from upcoming events? This cannot be undone.</p>
      ) : kind === 'seats' ? (
        <>
          <p className="break-words"><strong>{event.name}</strong> · {event.seatsAvailable} seats available</p>
          <label className="field">Seats to add
            <input required type="number" inputMode="numeric" name="seats" min="1" step="1"
              max={1000000 - event.seatsAvailable} />
          </label>
        </>
      ) : <EventFields event={event} />}
      {error && <p className="error" role="alert">{error}</p>}
      <button type="submit" className={kind === 'delete' ? 'danger' : 'primary'} disabled={busy}>
        {busy ? 'Saving…' : label.submit}
      </button>
    </form>
  </Dialog>
}

export function Manage({ events, refresh }: { events: TicketEvent[], refresh: Refresh }) {
  const [action, setAction] = useState<Action | null>(null)
  const control = 'inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full px-2.5 text-sm font-semibold hover:bg-[#f6f4ef] sm:px-3'

  return <>
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <h1 className="page-title">Manage events</h1>
      <button className="primary" onClick={() => setAction({ kind: 'create' })}>
        <Plus size={18} aria-hidden /> Add event
      </button>
    </div>
    {events.length === 0 && <p className="text-[#68686e]">No upcoming events.</p>}
    <div className="grid gap-3">
      {events.map(event => (
        <article key={event.id}
          className="flex flex-wrap items-center gap-4 rounded-[18px] border border-[#e7e5df] bg-white p-4 sm:p-5">
          <img className="h-20 w-20 shrink-0 rounded-xl object-cover sm:h-24 sm:w-36" src={art(event)} alt="" />
          <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
            <p className="text-xs font-semibold tracking-wide text-[#68686e]">{event.eventCode} · {event.category}</p>
            <h2 className="my-1 text-lg font-bold leading-tight">{event.name}</h2>
            <p className="text-sm text-[#68686e]">{when(event.startsAt)} · {event.venue}</p>
            <p className="mt-1 text-sm font-semibold">{price(event.ticketPrice)} · {event.seatsAvailable} seats available</p>
          </div>
          <div className="flex w-full flex-wrap items-center justify-between gap-1 border-t border-[#e7e5df] pt-2 lg:w-auto lg:border-0 lg:pt-0">
            <button className={control} onClick={() => setAction({ kind: 'edit', event })}>
              <Pencil size={15} aria-hidden /> Edit
            </button>
            <button className={control} onClick={() => setAction({ kind: 'seats', event })}>
              <Armchair size={16} aria-hidden /> Add seats
            </button>
            <button className={control + ' text-[#b72b1b]'} onClick={() => setAction({ kind: 'delete', event })}>
              <Trash2 size={15} aria-hidden /> Delete
            </button>
          </div>
        </article>
      ))}
    </div>
    {action && <EventDialog action={action} close={() => setAction(null)} refresh={refresh} />}
  </>
}
