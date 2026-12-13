import { useState, type FormEvent } from 'react'
import { ArrowRight, Eye, EyeOff } from 'lucide-react'
import type { Session } from '../shared/types'
import { api, Brand } from './common'

export function Auth({ enter, expired }: { enter: (session: Session) => void, expired: boolean }) {
  const [create, setCreate] = useState(false)
  const [show, setShow] = useState(false)
  const [error, setError] = useState(expired ? 'Your session has expired. Please sign in again.' : '')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const values = Object.fromEntries(new FormData(e.currentTarget))
      enter(await api<Session>(create ? '/auth/register' : '/auth/login', 'POST', values))
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return <main className="auth">
    <section className="relative flex flex-col justify-center px-1 py-10">
      <div className="auth-brand"><Brand/></div>
      <form className="mx-auto w-full max-w-[394px]" onSubmit={submit}>
        <h1>{create ? 'Create your account' : 'Welcome back'}</h1>
        <p className="mt-2 mb-8 text-[#66656b]">{create ? 'Find events and book tickets in one place.' : 'Sign in to discover events and manage your tickets.'}</p>
        {create && <label className="field mb-5">Full name<input name="name" placeholder="Your name" maxLength={80} required autoComplete="name"/></label>}
        <label className="field mb-5">Email address<input type="email" name="email" placeholder="you@example.com" autoComplete="email" required/></label>
        <div className="field relative">
          <label htmlFor="password">Password</label>
          <input id="password" name="password" className="pr-11" minLength={8} maxLength={256} required type={show ? 'text' : 'password'}
            autoComplete={create ? 'new-password' : 'current-password'} placeholder={create ? 'At least 8 characters' : 'Enter your password'}/>
          <button type="button" className="absolute right-1.5 bottom-1.5 flex size-9 items-center justify-center text-[#69696e]" aria-label={show ? 'Hide password' : 'Show password'}
            onClick={() => setShow(!show)}>{show ? <EyeOff size={19}/> : <Eye size={19}/>}</button>
        </div>
        {error && <p role="alert" className="error mt-4">{error}</p>}
        <button className="primary mt-7 w-full" disabled={busy}>{busy ? 'Please wait…' : create ? 'Create account' : 'Sign in'} <ArrowRight size={18}/></button>
        <p className="mt-6 text-center text-[15px] text-[#68686e]">{create ? 'Already have an account?' : 'New to Encore?'}{' '}
          <button type="button" className="link" disabled={busy} onClick={() => { setCreate(!create); setError(''); setShow(false) }}>
            {create ? 'Sign in' : 'Create account'}
          </button>
        </p>
      </form>
    </section>
    <aside className="auth-art" aria-hidden="true">
      <h2>Good times<br/>start here.</h2>
      <img src="/art/jazz.svg" alt=""/>
      <div className="stub"><span>Admit one</span><span className="barcode"/></div>
    </aside>
  </main>
}
