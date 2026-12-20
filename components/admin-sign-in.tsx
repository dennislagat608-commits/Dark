'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { signIn } from '@/lib/auth-client'

export function AdminSignIn() {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    const form = new FormData(event.currentTarget)
    const result = await signIn.email({
      email: String(form.get('email') ?? ''),
      password: String(form.get('password') ?? ''),
    })
    if (result.error) {
      setError('Sign-in failed. Check your email and password.')
      setBusy(false)
      return
    }
    router.replace('/admin')
    router.refresh()
  }

  return (
    <main className="auth-card">
      <a className="brand" href="/"><span className="brand-mark" aria-hidden="true">T</span><span className="brand-name">TRADINGMAX GAINS</span></a>
      <h1 style={{ marginTop: 25 }}>Admin sign in</h1>
      <p>Use the administrator credentials configured for this store.</p>
      <form onSubmit={submit}>
        <div className="field"><label htmlFor="email">Email</label><input id="email" name="email" type="email" autoComplete="username" required maxLength={254} /></div>
        <div className="field"><label htmlFor="password">Password</label><input id="password" name="password" type="password" autoComplete="current-password" required minLength={12} /></div>
        {error && <p className="notice" role="alert">{error}</p>}
        <div className="modal-actions"><button className="button button-primary" type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button></div>
      </form>
    </main>
  )
}
