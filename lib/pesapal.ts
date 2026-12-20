import 'server-only'

import { createHash, timingSafeEqual } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { orders, storeSettings } from '@/lib/db/schema'

type JsonRecord = Record<string, unknown>

let cachedToken: { value: string; expiresAt: number } | undefined
let ipnRegistration: Promise<string> | undefined

export function pesapalApiBase() {
  return process.env.VERCEL_ENV === 'production'
    ? 'https://pay.pesapal.com/v3'
    : 'https://cybqa.pesapal.com/pesapalv3'
}

export function appOrigin() {
  const configured =
    process.env.BETTER_AUTH_URL ??
    process.env.VERCEL_URL ??
    process.env.V0_RUNTIME_URL ??
    process.env.VERCEL_PROJECT_PRODUCTION_URL ??
    'http://localhost:3000'
  const url = new URL(configured.startsWith('http') ? configured : `https://${configured}`)
  return url.origin
}

async function parseResponse(response: Response): Promise<JsonRecord> {
  const body: unknown = await response.json().catch(() => null)
  if (!response.ok || !body || typeof body !== 'object' || Array.isArray(body)) {
    throw new Error('Pesapal request failed')
  }
  return body as JsonRecord
}

async function getAccessToken() {
  if (cachedToken && cachedToken.expiresAt > Date.now() + 20_000) return cachedToken.value

  const consumerKey = process.env.PESAPAL_CONSUMER_KEY
  const consumerSecret = process.env.PESAPAL_CONSUMER_SECRET
  if (!consumerKey || !consumerSecret) throw new Error('Payment credentials are not configured')

  const response = await fetch(`${pesapalApiBase()}/api/Auth/RequestToken`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ consumer_key: consumerKey, consumer_secret: consumerSecret }),
    cache: 'no-store',
  })
  const body = await parseResponse(response)
  if (typeof body.token !== 'string' || !body.token) throw new Error('Pesapal did not return an access token')
  cachedToken = { value: body.token, expiresAt: Date.now() + 4 * 60_000 }
  return body.token
}

async function pesapalRequest(path: string, init: RequestInit = {}) {
  const token = await getAccessToken()
  const response = await fetch(`${pesapalApiBase()}${path}`, {
    ...init,
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...init.headers,
    },
    cache: 'no-store',
  })
  return parseResponse(response)
}

async function getIpnId() {
  if (!ipnRegistration) {
    ipnRegistration = (async () => {
      const [saved] = await db
        .select({ id: storeSettings.pesapalIpnId })
        .from(storeSettings)
        .where(eq(storeSettings.id, 'pesapal'))
        .limit(1)
      if (saved?.id) return saved.id

      const result = await pesapalRequest('/api/URLSetup/RegisterIPN', {
        method: 'POST',
        body: JSON.stringify({
          url: `${appOrigin()}/api/payments/ipn`,
          ipn_notification_type: 'GET',
        }),
      })
      const ipnId = typeof result.ipn_id === 'string' ? result.ipn_id : ''
      if (!ipnId) throw new Error('Pesapal did not register an IPN')

      await db
        .insert(storeSettings)
        .values({ id: 'pesapal', pesapalIpnId: ipnId })
        .onConflictDoUpdate({
          target: storeSettings.id,
          set: { pesapalIpnId: ipnId, updatedAt: new Date() },
        })
      return ipnId
    })().catch((error) => {
      ipnRegistration = undefined
      throw error
    })
  }
  return ipnRegistration
}

export async function submitPesapalOrder(input: {
  merchantReference: string
  amountKes: number
  customerName: string
  customerEmail: string
  customerPhone: string
  orderId: string
  accessToken: string
}) {
  const notificationId = await getIpnId()
  const callback = new URL('/payment/return', appOrigin())
  callback.searchParams.set('orderId', input.orderId)
  callback.searchParams.set('token', input.accessToken)
  const nameParts = input.customerName.trim().split(/\s+/)

  const result = await pesapalRequest('/api/Transactions/SubmitOrderRequest', {
    method: 'POST',
    body: JSON.stringify({
      id: input.merchantReference,
      currency: 'KES',
      amount: input.amountKes,
      description: 'TRADINGMAX GAINS digital app purchase',
      callback_url: callback.toString(),
      notification_id: notificationId,
      billing_address: {
        email_address: input.customerEmail,
        phone_number: input.customerPhone,
        country_code: 'KE',
        first_name: nameParts[0] || 'Customer',
        last_name: nameParts.slice(1).join(' ') || 'Customer',
      },
    }),
  })

  const trackingId = typeof result.order_tracking_id === 'string' ? result.order_tracking_id : ''
  const redirectUrl = typeof result.redirect_url === 'string' ? result.redirect_url : ''
  if (!trackingId || !redirectUrl) throw new Error('Pesapal did not return checkout details')

  const redirect = new URL(redirectUrl)
  const expectedHost = new URL(pesapalApiBase()).hostname
  if (redirect.protocol !== 'https:' || redirect.hostname !== expectedHost) {
    throw new Error('Pesapal returned an unexpected checkout destination')
  }
  return { trackingId, redirectUrl: redirect.toString() }
}

export async function refreshPesapalOrder(order: typeof orders.$inferSelect) {
  if (!order.pesapalTrackingId) return { status: order.status, verified: false }

  const result = await pesapalRequest(
    `/api/Transactions/GetTransactionStatus?orderTrackingId=${encodeURIComponent(order.pesapalTrackingId)}`,
    { method: 'GET' },
  )
  const description = String(result.payment_status_description ?? '').trim().toUpperCase()
  const amount = Number(result.amount)
  const currency = String(result.currency ?? '').trim().toUpperCase()
  const merchantReference = String(result.merchant_reference ?? '').trim()
  const matchesOrder =
    Number.isFinite(amount) &&
    amount === order.amountKes &&
    currency === order.currency &&
    merchantReference === order.merchantReference

  if (!matchesOrder) return { status: order.status, verified: false }

  if (description === 'COMPLETED') {
    await db.update(orders).set({ status: 'paid', updatedAt: new Date() }).where(eq(orders.id, order.id))
    return { status: 'paid', verified: true }
  }

  if (['FAILED', 'INVALID', 'REVERSED', 'CANCELLED'].includes(description)) {
    await db.update(orders).set({ status: 'failed', updatedAt: new Date() }).where(eq(orders.id, order.id))
    return { status: 'failed', verified: false }
  }

  return { status: 'pending', verified: false }
}

export function hashAccessToken(token: string) {
  return createHash('sha256').update(token).digest('hex')
}

export function isValidAccessToken(token: string, storedHash: string) {
  if (!/^[A-Za-z0-9_-]{40,64}$/.test(token)) return false
  const supplied = Buffer.from(hashAccessToken(token), 'hex')
  const expected = Buffer.from(storedHash, 'hex')
  return supplied.length === expected.length && timingSafeEqual(supplied, expected)
}
