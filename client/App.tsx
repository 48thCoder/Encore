import { Suspense, lazy, useEffect, useRef, useState } from 'react'
import { BadgeCheck, CalendarRange, ChevronDown, Compass, LogOut, Ticket, X } from 'lucide-react'
import type { Booking, Session, TicketEvent } from '../shared/types'
import { api, Brand, currentSession } from './common'

const Auth = lazy(() => import('./Auth').then(m => ({ default: m.Auth })))
const Discover = lazy(() => import('./Discover').then(m => ({ default: m.Discover })))
const Bookings = lazy(() => import('./Bookings').then(m => ({ default: m.Bookings })))
const BookingDialog = lazy(() => import('./Bookings').then(m => ({ default: m.BookingDialog })))
const Manage = lazy(() => import('./Manage').then(m => ({ default: m.Manage })))

const pages = { Discover: Compass, 'My bookings': Ticket, Manage: CalendarRange }
type Page = keyof typeof pages

function Home({ user, leave }: { user: Session['user'], leave: () => void }) {
  const [page, setPage] = useState<Page>('Discover')
  const [open, setOpen] = useState(false)
  const account = useRef<HTMLDivElement>(null)
  const [events, setEvents] = useState<TicketEvent[]>([])
  const [bookings, setBookings] = useState<Booking[]>([])
  const [selected, setSelected] = useState<TicketEvent | null>(null)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  const [ready, setReady] = useState<Page>()
  const [now, setNow] = useState(Date.now)

  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 1000)
    const onClick = (e: MouseEvent) => { if (!account.current?.contains(e.target as Node)) setOpen(false) }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('click', onClick)
    document.addEventListener('keydown', onKey)
    return () => {
      clearInterval(tick)
      document.removeEventListener('click', onClick)
      document.removeEventListener('keydown', onKey)
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    const signal = controller.signal
    setError('')
    const fetchPage = page === 'My bookings'
      ? api<Booking[]>('/bookings/me', 'GET', undefined, signal).then(setBookings)
      : api<TicketEvent[]>('/events', 'GET', undefined, signal).then(setEvents)
    fetchPage.then(() => setReady(page)).catch(err => { if (!signal.aborted) setError(err.message) })
    return () => controller.abort()
  }, [page, revision])

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(''), 3800)
    return () => clearTimeout(timer)
  }, [notice, revision])

  function refresh(message: string) {
    setNotice(message)
    setRevision(n => n + 1)
  }

  function visit(destination: Page) {
    setNotice('')
    setPage(destination)
    setOpen(false)
    window.scrollTo(0, 0)
  }

  return <>
    <header>
      <div className="wrap topbar">
        <button onClick={() => visit('Discover')} aria-label="Encore home"><Brand/></button>
        <nav>{(Object.keys(pages) as Page[]).map(label => {
          if (label === 'Manage' && user.role !== 'admin') return null
          const Icon = pages[label]
          return <button key={label} aria-current={page === label ? 'page' : undefined} onClick={() => visit(label)}>
            <Icon size={18}/>{label}
          </button>
        })}</nav>
        <div className="account" ref={account}>
          <button className="flex items-center gap-2.5" aria-label="Account" aria-expanded={open} onClick={() => setOpen(!open)}>
            <span className="avatar">{user.name.split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase()}</span>
            <span className="hidden max-w-32 truncate text-sm font-semibold md:block">{user.name}</span>
            <ChevronDown size={16}/>
          </button>
          {open && <div className="menu">
            <strong>{user.name}</strong><p className="mb-4 truncate text-sm text-[#68686e]">{user.email}</p>
            <button onClick={leave} className="flex w-full items-center gap-2 border-t border-[#e7e5df] pt-3 text-sm font-semibold"><LogOut size={16}/>Sign out</button>
          </div>}
        </div>
      </div>
    </header>
    <main className="wrap content">
      {notice && <div className="toast" role="status"><BadgeCheck size={21}/>{notice}
        <button onClick={() => setNotice('')} aria-label="Dismiss"><X size={17}/></button></div>}
      {error ? <div className="empty"><p role="alert">{error}</p><button className="link" onClick={() => refresh('')}>Try again</button></div>
        : ready !== page ? <p className="empty" role="status">Loading…</p>
        : <Suspense fallback={<p className="empty" role="status">Loading…</p>}>
            {page === 'Discover' ? <Discover events={events} book={setSelected} now={now}/>
              : page === 'Manage' ? <Manage events={events} refresh={refresh}/>
              : <Bookings bookings={bookings} now={now} refresh={refresh} discover={() => visit('Discover')}/>}
          </Suspense>}
      {selected && <Suspense fallback={null}><BookingDialog event={selected} close={() => setSelected(null)} now={now} refresh={refresh}/></Suspense>}
    </main>
  </>
}

export function App() {
  const [session, setSession] = useState(currentSession)
  const [expired, setExpired] = useState(false)

  function leave(expired: boolean) {
    sessionStorage.removeItem('encore')
    setExpired(expired)
    setSession(null)
  }

  useEffect(() => {
    const expire = () => leave(true)
    window.addEventListener('session-expired', expire)
    return () => window.removeEventListener('session-expired', expire)
  }, [])

  return session ? <Home user={session.user} leave={() => leave(false)}/> :
    <Suspense fallback={<p className="empty" role="status">Loading…</p>}>
      <Auth enter={s => { sessionStorage.setItem('encore', JSON.stringify(s)); setSession(s) }} expired={expired}/>
    </Suspense>
}
