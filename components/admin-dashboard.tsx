'use client'

import { useState } from 'react'
import { upload } from '@vercel/blob/client'
import { signOut } from '@/lib/auth-client'
import { useRouter } from 'next/navigation'

type Product = { id: string; name: string; category: string; priceKes: number; version: string; status: string; createdAt: Date }

export function AdminDashboard({ email, products }: { email: string; products: Product[] }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')

  async function createProduct(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formElement = event.currentTarget
    const form = new FormData(formElement)
    const file = form.get('apk')
    if (!(file instanceof File) || !file.name.toLowerCase().endsWith('.apk') || file.size === 0) {
      setNotice('Choose a valid .apk file before publishing.')
      return
    }
    if (file.size > 200 * 1024 * 1024) {
      setNotice('APK files must be 200 MB or smaller.')
      return
    }

    setBusy(true)
    setNotice('Uploading privately…')
    try {
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-120)
      const blob = await upload(`apps/${crypto.randomUUID()}-${safeName}`, file, {
        access: 'private',
        handleUploadUrl: '/api/admin/upload',
      })
      const response = await fetch('/api/admin/products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: form.get('name'),
          description: form.get('description'),
          category: form.get('category'),
          version: form.get('version'),
          maker: form.get('maker'),
          priceKes: Number(form.get('priceKes')),
          apkPath: blob.pathname,
          apkSizeBytes: file.size,
        }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not save this app.')
      formElement.reset()
      setNotice('App saved to the catalog.')
      router.refresh()
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'The app could not be saved. Try again.')
    } finally {
      setBusy(false)
    }
  }

  async function updateStatus(id: string, status: string) {
    setNotice('')
    const response = await fetch('/api/admin/products', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, status }),
    })
    if (!response.ok) {
      setNotice('Could not update this listing.')
      return
    }
    router.refresh()
  }

  async function logOut() {
    await signOut()
    router.replace('/admin/sign-in')
    router.refresh()
  }

  return (
    <main className="shell admin-wrap">
      <header className="topbar">
        <a className="brand" href="/"><span className="brand-mark" aria-hidden="true">T</span><span className="brand-name">TRADINGMAX GAINS</span></a>
        <div className="nav-actions"><a className="button button-quiet button-small" href="/">View store</a><button className="button button-quiet button-small" onClick={logOut}>Sign out</button></div>
      </header>
      <div className="admin-title"><div><div className="eyebrow"><span className="eyebrow-dot" /> Store administration</div><h1>App catalog</h1><p>Signed in as {email}. Upload private APKs and set a 50 or 100 KES price.</p></div></div>
      <section className="admin-panel" aria-labelledby="add-app-title">
        <h2 id="add-app-title">Add an app</h2>
        <p>APK files stay private and are only streamed after a verified Pesapal payment.</p>
        <form onSubmit={createProduct}>
          <div className="form-grid">
            <div className="field"><label htmlFor="name">App name</label><input id="name" name="name" required maxLength={80} /></div>
            <div className="field"><label htmlFor="maker">Maker</label><input id="maker" name="maker" required maxLength={80} /></div>
            <div className="field"><label htmlFor="category">Category</label><select id="category" name="category" defaultValue="Productivity"><option>Productivity</option><option>Creative</option><option>Tools</option></select></div>
            <div className="field"><label htmlFor="version">Version</label><input id="version" name="version" required maxLength={30} placeholder="1.0.0" /></div>
            <div className="field"><label htmlFor="priceKes">Price</label><select id="priceKes" name="priceKes" defaultValue="50"><option value="50">Standard · KES 50</option><option value="100">Premium · KES 100</option></select></div>
            <div className="field"><label htmlFor="apk">Android APK</label><input id="apk" name="apk" type="file" accept=".apk,application/vnd.android.package-archive,application/octet-stream" required /><small>Maximum file size: 200 MB.</small></div>
            <div className="field form-span"><label htmlFor="description">Description</label><input id="description" name="description" required maxLength={240} /></div>
          </div>
          {notice && <p className="notice" role="status">{notice}</p>}
          <div className="modal-actions"><button className="button button-primary" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Upload and add app'}</button></div>
        </form>
      </section>
      <section className="admin-panel" aria-labelledby="listings-title">
        <h2 id="listings-title">Listings</h2>
        <p>{products.length} app{products.length === 1 ? '' : 's'} in the catalog.</p>
        <div className="admin-list">
          {products.length ? products.map((product) => <article className="admin-product" key={product.id}>
            <div><h3>{product.name}</h3><p>{product.category} · v{product.version} · KES {product.priceKes} · {product.status}</p></div>
            <div className="admin-row-actions"><button className="button button-quiet button-small" onClick={() => updateStatus(product.id, product.status === 'published' ? 'draft' : 'published')}>{product.status === 'published' ? 'Unpublish' : 'Publish'}</button></div>
          </article>) : <div className="empty-state"><div><strong>No apps added yet</strong><span>Use the form above to publish the first listing.</span></div></div>}
        </div>
      </section>
    </main>
  )
}
