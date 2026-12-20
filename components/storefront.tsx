'use client'

import { useMemo, useRef, useState } from 'react'

type Product = {
  id: string
  slug: string
  name: string
  description: string
  category: string
  version: string
  maker: string
  priceKes: number
}

const categories = ['All apps', 'Productivity', 'Creative', 'Tools']
const kes = (amount: number) => `KES ${new Intl.NumberFormat('en-KE').format(amount)}`

export function Storefront({ products }: { products: Product[] }) {
  const [category, setCategory] = useState('All apps')
  const [query, setQuery] = useState('')
  const [cart, setCart] = useState<string[]>([])
  const [checkoutOpen, setCheckoutOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [paymentRedirect, setPaymentRedirect] = useState('')
  const checkoutKey = useRef('')
  const filtered = useMemo(() => products.filter((product) =>
    (category === 'All apps' || product.category === category) &&
    `${product.name} ${product.description} ${product.maker} ${product.category}`.toLowerCase().includes(query.trim().toLowerCase())
  ), [products, category, query])
  const cartProducts = products.filter((product) => cart.includes(product.id))
  const total = cartProducts.reduce((sum, product) => sum + product.priceKes, 0)

  function addToCart(id: string) {
    checkoutKey.current = ''
    setPaymentRedirect('')
    setCart((current) => current.includes(id) ? current : [...current, id])
    setNotice('Added to your cart.')
    window.setTimeout(() => setNotice(''), 2200)
  }

  async function checkout(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!cartProducts.length) return
    setBusy(true)
    setNotice('')
    const form = new FormData(event.currentTarget)
    try {
      checkoutKey.current ||= crypto.randomUUID()
      const response = await fetch('/api/payments/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          checkoutKey: checkoutKey.current,
          productIds: cart,
          customerName: String(form.get('customerName') ?? ''),
          customerEmail: String(form.get('customerEmail') ?? ''),
          customerPhone: String(form.get('customerPhone') ?? ''),
        }),
      })
      const result = await response.json()
      if (!response.ok || !result.redirectUrl) {
        if (response.status < 500 && response.status !== 409) checkoutKey.current = ''
        throw new Error(result.error || 'Checkout could not start.')
      }
      setPaymentRedirect(result.redirectUrl)
      setNotice('Your secure Pesapal checkout is ready in a new tab.')
      setBusy(false)
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Checkout could not start. Please try again.')
      setBusy(false)
    }
  }

  return (
    <>
      <header className="shell topbar">
        <a className="brand" href="#top" aria-label="TRADINGMAX GAINS home">
          <span className="brand-mark" aria-hidden="true">T</span>
          <span className="brand-name">TRADINGMAX GAINS</span>
        </a>
        <nav className="nav" aria-label="Main navigation">
          <a href="#apps">Browse apps</a>
          <a href="#pricing">Pricing</a>
        </nav>
        <div className="nav-actions">
          <button className="button button-quiet button-small" onClick={() => setCheckoutOpen(true)} aria-label={`Open cart with ${cart.length} apps`}>
            Cart <span className="font-mono">{cart.length}</span>
          </button>
          <a className="button button-primary button-small" href="/admin">Admin</a>
        </div>
      </header>

      <main id="top" className="shell">
        <section className="hero" aria-labelledby="hero-title">
          <div>
            <div className="eyebrow"><span className="eyebrow-dot" aria-hidden="true" /> Kenya · Android app store</div>
            <h1 id="hero-title">Useful apps.<br />Clear prices.</h1>
            <p className="hero-copy">A growing collection of Android tools from independent makers. Pay once in Kenyan shillings and get your download after payment is verified.</p>
            <div className="hero-actions">
              <a className="button button-primary" href="#apps">Browse the collection <span aria-hidden="true">→</span></a>
              <a className="button button-quiet" href="/admin/sign-in">Manage apps</a>
            </div>
            <p className="hero-note"><strong>Private downloads</strong><span aria-hidden="true">·</span>Pesapal-secured checkout<span aria-hidden="true">·</span>One-time purchase</p>
          </div>
          <aside className="price-panel" id="pricing" aria-label="Store pricing and payment details">
            <div className="price-panel-head">
              <div><p className="panel-kicker">Simple pricing</p><h2 className="panel-title">Choose what fits</h2></div>
              <span className="status-pill">KES checkout</span>
            </div>
            <div className="price-rows">
              <div className="price-row"><span>Standard apps</span><strong>{kes(50)}</strong></div>
              <div className="price-row"><span>Premium apps</span><strong>{kes(100)}</strong></div>
            </div>
            <p className="secure-note">Your payment is checked with Pesapal before any APK download is released.</p>
          </aside>
        </section>

        <section id="apps" aria-labelledby="apps-title">
          <div className="market-head">
            <div><p className="section-label">The marketplace</p><h2 id="apps-title">Find your next useful app</h2><p className="market-subcopy">New apps appear here when they are published by the store admin.</p></div>
            <div className="market-controls"><label className="sr-only" htmlFor="search">Search apps</label><input className="search" id="search" type="search" placeholder="Search the collection" value={query} onChange={(event) => setQuery(event.target.value)} /></div>
          </div>
          <div className="filters" role="group" aria-label="Filter apps by category">
            {categories.map((item) => <button key={item} className="filter-chip" aria-pressed={category === item} onClick={() => setCategory(item)}>{item}</button>)}
          </div>
          <div className="product-grid" aria-live="polite">
            {filtered.length ? filtered.map((product, index) => (
              <article className="product" key={product.id}>
                <div className="product-art"><div className="art-meta"><span>{product.category}</span><span>Android · APK</span></div><div className="art-code">{product.name.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase()}</div></div>
                <div className="product-info"><div className="product-category"><span>{product.maker}</span><span className="font-mono">v{product.version}</span></div><h3>{product.name}</h3><p className="product-desc">{product.description}</p><div className="product-foot"><span className="price">{kes(product.priceKes)}</span><button className="button button-primary button-small" onClick={() => addToCart(product.id)}>{cart.includes(product.id) ? 'Added' : 'Add to cart'}</button></div></div>
              </article>
            )) : <div className="empty-state"><div><strong>{products.length ? 'No matching apps' : 'The first apps are on the way'}</strong><span>{products.length ? 'Try another search or category.' : 'The catalog is ready. Check back soon for the first published listings.'}</span></div></div>}
          </div>
        </section>
        <section className="seller-note" aria-labelledby="seller-title">
          <div><h2 id="seller-title">Managing the store?</h2><p>Sign in to publish listings, set prices, and upload APKs securely.</p></div>
          <a className="button button-primary" href="/admin/sign-in">Open admin <span aria-hidden="true">→</span></a>
        </section>
      </main>
      <footer className="shell"><span>© {new Date().getFullYear()} TRADINGMAX GAINS</span><span>Only distribute software you own or are authorized to sell.</span></footer>
      {notice && <div className="toast" role="status" aria-live="polite">{notice}</div>}
      {checkoutOpen && <div className="overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setCheckoutOpen(false) }}>
        <section className="dialog" role="dialog" aria-modal="true" aria-labelledby="checkout-title">
          <div className="dialog-head"><div><h2 id="checkout-title">Your cart</h2><p className="dialog-copy">Payment is processed securely through Pesapal.</p></div><button className="close-button" onClick={() => setCheckoutOpen(false)} aria-label="Close checkout">×</button></div>
          {cartProducts.length ? <>
            <div className="cart-list">{cartProducts.map((product) => <div className="cart-line" key={product.id}><span>{product.name}</span><strong>{kes(product.priceKes)}</strong></div>)}</div>
            <div className="cart-total"><span>Total</span><span>{kes(total)}</span></div>
            <form onSubmit={checkout}>
              <div className="field"><label htmlFor="customerName">Full name</label><input id="customerName" name="customerName" autoComplete="name" required maxLength={100} /></div>
              <div className="field"><label htmlFor="customerEmail">Email for your receipt</label><input id="customerEmail" name="customerEmail" type="email" autoComplete="email" required maxLength={254} /></div>
              <div className="field"><label htmlFor="customerPhone">Kenyan phone number</label><input id="customerPhone" name="customerPhone" type="tel" autoComplete="tel" inputMode="tel" placeholder="07… or +254…" required maxLength={20} /><small>Use the number you want to pay with.</small></div>
              {notice && <p className="notice" role="status">{notice}</p>}
              <div className="modal-actions">{paymentRedirect ? <a className="button button-primary" href={paymentRedirect} target="_blank" rel="noopener noreferrer">Open Pesapal checkout</a> : <button type="submit" className="button button-primary" disabled={busy}>{busy ? 'Connecting to Pesapal…' : `Continue · ${kes(total)}`}</button>}</div>
            </form>
          </> : <div className="empty-state"><div><strong>Your cart is empty</strong><span>Add an app from the collection to begin checkout.</span></div></div>}
        </section>
      </div>}
    </>
  )
}
