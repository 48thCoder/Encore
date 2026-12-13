import { useEffect, useState, type FormEvent } from 'react'
import { ArrowUpRight, ArrowLeft, ArrowRight, Asterisk, Search, SlidersHorizontal, X } from 'lucide-react'
import type { TicketEvent } from '../shared/types'
import { api, art, Details, Dialog, price } from './common'

const colors: Record<string, string> = {
  jazz: '#ff572f', comedy: '#c49afa', sports: '#1836b7', music: '#ffd52d',
  theatre: '#80122e', workshop: '#86d9ba', conference: '#11194f'
}
const empty = { venue: '', from: '', to: '', minPrice: '', maxPrice: '' }
type Filters = typeof empty
type CardProps = { event: TicketEvent, book: (event: TicketEvent) => void, now: number }

function BookButton({ event, book, now, featured }: CardProps & { featured?: boolean }) {
  const reason = Date.parse(event.startsAt) <= now ? 'Started' : !event.seatsAvailable ? 'Sold out' : ''
  return <button className={featured ? 'primary' : 'card-book'} disabled={!!reason}
    onClick={() => book(event)}>
    {reason || (featured ? 'Book tickets' : 'Book')}
    {!reason && <ArrowUpRight size={featured ? 19 : 16}/>}
  </button>
}

function Featured({ next, multiple, ...props }: CardProps & { next: (delta: number) => void, multiple: boolean }) {
  const { event } = props
  const src = art(event)
  const key = src.split('/').pop()!.split('.')[0]
  const dark = ['sports', 'theatre', 'conference'].includes(key)
  return <section className={'feature' + (dark ? ' light' : '')} style={{ backgroundColor: colors[key] }}>
    <img alt="" src={src}/>
    <div className="feature-copy">
      <span className="eyebrow"><Asterisk size={22} strokeWidth={3.6}/>Featured event</span>
      <h1>{event.name}</h1>
      <Details event={event}/>
      <div className="mt-7 flex flex-wrap items-center gap-5">
        <BookButton {...props} featured/><strong className="text-lg">{price(event.ticketPrice)}</strong>
      </div>
    </div>
    {multiple && <div className="arrows">
      <button aria-label="Previous event" onClick={() => next(-1)}><ArrowLeft size={19}/></button>
      <button aria-label="Next event" onClick={() => next(1)}><ArrowRight size={19}/></button>
    </div>}
  </section>
}

function EventCard(props: CardProps) {
  const { event } = props
  return <article className="event-card">
    <div className="relative">
      <img alt="" src={art(event)}/>
      <span className="category-tag">{event.category}</span>
    </div>
    <div className="flex flex-1 flex-col p-5">
      <h3 className="mb-3 text-[22px] leading-tight font-bold tracking-[-.04em]">{event.name}</h3>
      <Details event={event}/>
      <div className="grow"/>
      <div className="mt-5 flex items-center justify-between gap-2 border-t border-[#eceae6] pt-4">
        <div>
          <strong className="text-lg">{price(event.ticketPrice)}</strong>
          {!!event.seatsAvailable && <p className={'text-[13px] ' + (event.seatsAvailable < 10 ? 'text-[#c63e15]' : 'text-[#68686e]')}>
            {event.seatsAvailable < 10 ? 'Only ' : ''}{event.seatsAvailable} {event.seatsAvailable === 1 ? 'seat' : 'seats'} left
          </p>}
        </div>
        <BookButton {...props}/>
      </div>
    </div>
  </article>
}

function FilterDialog({ values, apply, close }: { values: Filters, apply: (v: Filters) => void, close: () => void }) {
  const [error, setError] = useState('')
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fields = Object.fromEntries(new FormData(e.currentTarget)) as Filters
    if ((fields.from && fields.to && fields.from > fields.to) ||
        (fields.minPrice && fields.maxPrice && Number(fields.minPrice) > Number(fields.maxPrice))) {
      setError('Check your date and price ranges.')
      return
    }
    apply(fields)
  }
  return <Dialog title="Filter events" close={close}>
    <form onSubmit={submit} className="grid grid-cols-2 gap-4">
      <label className="field col-span-2">Venue<input name="venue" placeholder="Venue or city" defaultValue={values.venue}/></label>
      <label className="field">From<input type="date" name="from" defaultValue={values.from}/></label>
      <label className="field">To<input type="date" name="to" defaultValue={values.to}/></label>
      <label className="field">Minimum price<input type="number" min="0" step="0.01" name="minPrice" placeholder="₹0" defaultValue={values.minPrice}/></label>
      <label className="field">Maximum price<input type="number" min="0" step="0.01" name="maxPrice" placeholder="Any price" defaultValue={values.maxPrice}/></label>
      {error && <p role="alert" className="error col-span-2">{error}</p>}
      <button type="button" className="secondary" onClick={() => apply(empty)}>Reset</button>
      <button className="primary">Apply filters</button>
    </form>
  </Dialog>
}

function dateBound(day: string, end: boolean) {
  return new Date(day + (end ? 'T23:59:59.999' : 'T00:00:00')).toISOString()
}

export function Discover({ events, book, now }: { events: TicketEvent[], book: CardProps['book'], now: number }) {
  const [index, setIndex] = useState(0)
  const [category, setCategory] = useState('')
  const [name, setName] = useState('')
  const [filters, setFilters] = useState(empty)
  const [dialog, setDialog] = useState(false)
  const [results, setResults] = useState<TicketEvent[]>([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries({ name, category, ...filters })) {
    if (value.trim()) params.set(key, key === 'from' || key === 'to' ? dateBound(value, key === 'to') : value.trim())
  }
  const query = params.toString()

  useEffect(() => {
    setError('')
    setLoading(!!query)
    if (!query) return
    const controller = new AbortController()
    const delay = setTimeout(async () => {
      try {
        const found = await api<TicketEvent[]>('/events/search?' + query, 'GET', undefined, controller.signal)
        setResults(found)
      } catch (err) {
        if (!controller.signal.aborted) setError((err as Error).message)
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }, 150)
    return () => { clearTimeout(delay); controller.abort() }
  }, [query, events])

  const featured = !query && events.length ? events[index % events.length] : null
  const cards = query ? results : events.filter(event => event !== featured)
  const categories = [...new Set(events.map(e => e.category))].sort()
  const clear = () => { setName(''); setFilters(empty); setCategory('') }

  return <>
    {featured && <Featured event={featured} now={now} book={book} multiple={events.length > 1}
      next={delta => setIndex(i => (i + events.length + delta) % events.length)}/>}
    <section>
      <div className="discover-tools">
        <h2 className="page-title">{query ? 'Search results' : 'Upcoming events'}</h2>
        <div className="flex min-w-0 gap-2.5">
          <div className="search">
            <Search size={19}/><input type="search" value={name} onChange={e => setName(e.target.value)}
              aria-label="Search events" placeholder="Search events" maxLength={150}/>
          </div>
          <button className="secondary" onClick={() => setDialog(true)}><SlidersHorizontal size={17}/>Filters</button>
        </div>
      </div>
      <div className="chips">
        <button aria-pressed={!category} onClick={() => setCategory('')}>All</button>
        {categories.map(c => <button key={c} aria-pressed={category === c} onClick={() => setCategory(category === c ? '' : c)}>{c}</button>)}
        {query && <button className="clear" onClick={clear}><X size={15}/>Clear filters</button>}
      </div>
      {loading ? <p className="empty">Searching…</p> : error ? <p role="alert" className="error">{error}</p>
        : cards.length ? <div className="event-grid">{cards.map(event => <EventCard key={event.id} event={event} now={now} book={book}/>)}</div>
        : <p className="empty">{query ? 'No events match these filters.' : featured ? 'No other events scheduled yet.' : 'No upcoming events yet.'}</p>}
    </section>
    {dialog && <FilterDialog values={filters} close={() => setDialog(false)} apply={values => { setFilters(values); setDialog(false) }}/>}
  </>
}
