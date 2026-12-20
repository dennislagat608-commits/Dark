import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '@/lib/db'
import { orderItems, orders } from '@/lib/db/schema'
import { isValidAccessToken, refreshPesapalOrder } from '@/lib/pesapal'

export const runtime = 'nodejs'

export async function POST(request: Request) {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return Response.json({ error: 'Invalid request' }, { status: 400 })
  }
  const parsed = z.object({ orderId: z.string().uuid(), token: z.string().min(40).max(64) }).safeParse(body)
  if (!parsed.success) return Response.json({ error: 'Payment not found.' }, { status: 404 })

  const [order] = await db.select().from(orders).where(eq(orders.id, parsed.data.orderId)).limit(1)
  if (!order || !isValidAccessToken(parsed.data.token, order.accessTokenHash)) {
    return Response.json({ error: 'Payment not found.' }, { status: 404 })
  }

  try {
    const result = await refreshPesapalOrder(order)
    const items = result.verified
      ? await db.select({ id: orderItems.productId, name: orderItems.productName, priceKes: orderItems.priceKes }).from(orderItems).where(eq(orderItems.orderId, order.id))
      : []
    return Response.json({ status: result.status, items }, { headers: { 'Cache-Control': 'no-store' } })
  } catch {
    return Response.json({ error: 'Payment status is temporarily unavailable. Check again shortly.' }, { status: 503 })
  }
}
