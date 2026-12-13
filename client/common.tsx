import { useEffect, useRef, type ReactNode } from 'react'
import { CalendarDays, MapPin, X } from 'lucide-react'
import type { Session, TicketEvent } from '../shared/types'

export function currentSession(): Session | null {
  return JSON.parse(sessionStorage.getItem('encore') || 'null')
}

export async function api<T>(path: string, method = 'GET', body?: unknown, signal?: AbortSignal): Promise<T> {
  const auth = currentSession()
  const response = await fetch('/api' + path, {
    method, signal, body: JSON.stringify(body),
    headers: {
      'Content-Type': 'application/json',
      ...(auth && { Authorization: 'Bearer ' + auth.token })
    }
  })
  if (response.status === 401 && auth && currentSession()?.token === auth.token) {
    window.dispatchEvent(new Event('session-expired'))
  }
  const data = await response.json()
  if (!response.ok) throw new Error(data.error || 'Unable to complete your request.')
  return data
}

export const price = (amount: number) => amount === 0 ? 'Free' :
  '₹' + amount.toLocaleString('en-IN', { maximumFractionDigits: 2 })
export const when = (date: string) => {
  const d = new Date(date)
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
    + ' · ' + d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
}

const artNames: Record<string, string> = {
  music: 'music', concert: 'music', comedy: 'comedy', sports: 'sports',
  theatre: 'theatre', workshop: 'workshop', conference: 'conference', jazz: 'jazz'
}

export function art(event: TicketEvent) {
  const key = event.eventCode === 'JAZZ-01' ? 'jazz' : event.category.toLowerCase()
  return '/art/' + (Object.hasOwn(artNames, key) ? artNames[key] : 'conference') + '.svg'
}

export function Brand() {
  return <span className="brand">
    <svg viewBox="0 0 40 38" width="40" height="38" fill="currentColor" aria-hidden="true">
      <g transform="rotate(-23 20 19)">
        <path fill="#ff572f" d="M6 7h28a3 3 0 0 1 3 3v5a4 4 0 0 0 0 8v5a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3v-5a4 4 0 0 0 0-8v-5a3 3 0 0 1 3-3Z"/>
        <path d="M20 10v18M12.2 14.5l15.6 9m0-9-15.6 9" stroke="white" strokeWidth="3.6"/>
      </g>
    </svg>encore
  </span>
}

export function Details({ event }: { event: TicketEvent }) {
  return <div className="details">
    <span><CalendarDays size={16}/>{when(event.startsAt)}</span>
    <span><MapPin size={16}/>{event.venue}</span>
  </div>
}

export function Dialog({ title, close, children }: { title: string, close: () => void, children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const node = dialog.current!
    node.showModal()
    return () => node.close()
  }, [])
  return <dialog ref={dialog} aria-labelledby="dialog-title" onCancel={e => { e.preventDefault(); close() }}
    onClick={e => { if (e.target === dialog.current) close() }}>
    <div className="p-6 sm:p-7">
      <div className="mb-5 flex items-center justify-between gap-4">
        <h2 className="text-2xl font-bold tracking-tight" id="dialog-title">{title}</h2>
        <button className="icon-button" type="button" aria-label="Close" onClick={close}><X size={19}/></button>
      </div>
      {children}
    </div>
  </dialog>
}
