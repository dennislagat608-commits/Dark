'use client'

import { useState } from 'react'

type DownloadItem = { id: string; name: string; priceKes: number }

export function PaymentReturn({ orderId, token }: { orderId: string; token: string }) {
  const [status, setStatus] = useState<'idle' | 'pending' | 'paid' | 'failed' | 'error'>('idle')
  const [items, setItems] = useState<DownloadItem[]>([])
  const [busy, setBusy] = useState(false)

  async function verify() {
    setBusy(true)
    setStatus('idle')
    try {
      const response = await fetch('/api/payments/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId, token }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error('verification')
      setStatus(result.status === 'paid' ? 'paid' : result.status === 'failed' ? 'failed' : 'pending')
      setItems(result.items ?? [])
    } catch {
      setStatus('error')
    } finally {
      setBusy(false)
    }
  }

  const message = {
    idle: 'Confirm your Pesapal payment to unlock the downloads.',
    pending: 'Pesapal has not confirmed this payment yet. Wait a moment and check again.',
    paid: 'Payment verified. Your downloads are ready.',
    failed: 'Pesapal did not confirm this payment. No download has been released.',
    error: 'We could not check the payment status right now. Try again shortly.',
  }[status]

  return (
    <main className="payment-state">
      <a className="brand" href="/"><span className="brand-mark" aria-hidden="true">T</span><span className="brand-name">TRADINGMAX GAINS</span></a>
      <div className="eyebrow" style={{ marginTop: 28 }}><span className="eyebrow-dot" /> Pesapal checkout</div>
      <h1>Payment return</h1>
      <p role="status" aria-live="polite">{message}</p>
      {status === 'paid' ? <div className="download-list">{items.map((item) => <a className="button button-primary" key={item.id} href={`/api/download/${encodeURIComponent(orderId)}?token=${encodeURIComponent(token)}&productId=${encodeURIComponent(item.id)}`}>Download {item.name} · APK</a>)}</div> : <button className="button button-primary" disabled={busy || !orderId || !token} onClick={verify}>{busy ? 'Checking with Pesapal…' : status === 'failed' ? 'Check again' : 'Check payment status'}</button>}
      <p className="notice">Downloads are released only after the payment provider confirms the order, amount, and currency.</p>
      <a className="text-link" href="/">Return to store</a>
    </main>
  )
}
