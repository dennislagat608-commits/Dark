import { randomBytes, randomUUID } from 'node:crypto'
import { and, eq, inArray } from 'drizzle-orm'
import { z } from 'zod'
import { isTrustedAppOrigin } from '@/lib/admin'
import { db } from '@/lib/db'
import { orderItems, orders, products } from '@/lib/db/schema'
import { appOrigin, hashAccessToken, submitPesapalOrder } from '@/lib/pesapal'

export const runtime = 'nodejs'

const checkoutInput = z.object({
  productIds: z.array(z.string().uuid()).min(1).max(10),
  checkoutKey: z.string().uuid(),
  customerName: z.string().trim().min(2).max(100),
  customerEmail: z.string().trim().email().max(254),
  customerPhone: z.string().trim().min(9).max(20),
}).strict()

function normalizeKenyanPhone(value: string) {
  const compact = value.replace(/[\s()-]/g, '')
  if (/^0[17]\d{8}$/.test(compact)) return `254${compact.slice(1)}`
  if (/^\+?254[17]\d{8}$/.test(compact)) return compact.replace(/^\+/, '')
  return null
}

function makeReference() {
  return `TMG-${randomUUID().replaceAll('-', '').slice(0, 20)}`
}

export async function POST(request: Request) {
  if (!(await isTrustedAppOrigin(request))) return Response.json({ error: 'Forbidden' }, { status: 403 })

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return Response.json({ error: 'Invalid request' }, { status: 400 })
  }
  const parsed = checkoutInput.safeParse(body)
  if (!parsed.success) return Response.json({ error: 'Check your contact details and cart.' }, { status: 400 })
  const input = parsed.data
  const productIds = [...new Set(input.productIds)]
  if (productIds.length !== input.productIds.length) return Response.json({ error: 'Duplicate app in cart.' }, { status: 400 })
  const phone = normalizeKenyanPhone(input.customerPhone)
  if (!phone) return Response.json({ error: 'Enter a valid Kenyan mobile number.' }, { status: 400 })

  const [existing] = await db.select().from(orders).where(eq(orders.idempotencyKey, input.checkoutKey)).limit(1)
  if (existing) {
    if (existing.pesapalRedirectUrl) return Response.json({ redirectUrl: existing.pesapalRedirectUrl })
    return Response.json({ error: 'This payment attempt is still being reconciled. Please contact store support before retrying.' }, { status: 409 })
  }

  const selected = await db
    .select({ id: products.id, name: products.name, priceKes: products.priceKes })
    .from(products)
    .where(and(inArray(products.id, productIds), eq(products.status, 'published')))

  if (selected.length !== productIds.length) return Response.json({ error: 'One or more apps are no longer available.' }, { status: 400 })
  const amountKes = selected.reduce((sum, product) => sum + product.priceKes, 0)
  if (!Number.isSafeInteger(amountKes) || amountKes <= 0) return Response.json({ error: 'Invalid checkout total.' }, { status: 400 })

  const orderId = randomUUID()
  const accessToken = randomBytes(32).toString('base64url')
  const merchantReference = makeReference()
  const normalizedEmail = input.customerEmail.toLowerCase()
  const normalizedName = input.customerName.replace(/[\u0000-\u001f\u007f]/g, '').trim()

  try {
    await db.transaction(async (tx) => {
      await tx.insert(orders).values({
        id: orderId,
        merchantReference,
        idempotencyKey: input.checkoutKey,
        customerEmail: normalizedEmail,
        customerPhone: phone,
        amountKes,
        currency: 'KES',
        status: 'pending',
        accessTokenHash: hashAccessToken(accessToken),
      })
      await tx.insert(orderItems).values(selected.map((product) => ({
        id: randomUUID(),
        orderId,
        productId: product.id,
        productName: product.name,
        priceKes: product.priceKes,
      })))
    })
  } catch {
    const [racedOrder] = await db.select().from(orders).where(eq(orders.idempotencyKey, input.checkoutKey)).limit(1)
    if (racedOrder?.pesapalRedirectUrl) return Response.json({ redirectUrl: racedOrder.pesapalRedirectUrl })
    return Response.json({ error: 'Checkout could not be created. Please try again.' }, { status: 409 })
  }

  try {
    const payment = await submitPesapalOrder({
      merchantReference,
      amountKes,
      customerName: normalizedName,
      customerEmail: normalizedEmail,
      customerPhone: phone,
      orderId,
      accessToken,
    })
    await db.update(orders).set({
      pesapalTrackingId: payment.trackingId,
      pesapalRedirectUrl: payment.redirectUrl,
      updatedAt: new Date(),
    }).where(eq(orders.id, orderId))
    return Response.json({ redirectUrl: payment.redirectUrl }, { headers: { 'Cache-Control': 'no-store' } })
  } catch {
    return Response.json({ error: 'Pesapal checkout could not be confirmed. Do not retry this payment yet; contact store support.' }, { status: 502 })
  }
}
