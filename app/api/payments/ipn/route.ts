import { eq } from 'drizzle-orm'
import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { orders } from '@/lib/db/schema'
import { refreshPesapalOrder } from '@/lib/pesapal'

export const runtime = 'nodejs'

export async function GET(request: NextRequest) {
  const trackingId = request.nextUrl.searchParams.get('OrderTrackingId')
  const merchantReference = request.nextUrl.searchParams.get('OrderMerchantReference')
  if (!trackingId || !merchantReference || trackingId.length > 200 || merchantReference.length > 100) {
    return new Response('Invalid notification', { status: 400 })
  }

  const [order] = await db.select().from(orders).where(eq(orders.merchantReference, merchantReference)).limit(1)
  if (!order) return new Response('OK', { status: 200 })
  if (order.pesapalTrackingId && order.pesapalTrackingId !== trackingId) return new Response('OK', { status: 200 })

  try {
    const current = order.pesapalTrackingId ? order : (await db.update(orders)
      .set({ pesapalTrackingId: trackingId, updatedAt: new Date() })
      .where(eq(orders.id, order.id))
      .returning())[0]
    if (current) await refreshPesapalOrder(current)
  } catch {
    return new Response('Temporary error', { status: 503 })
  }
  return new Response('OK', { status: 200 })
}
