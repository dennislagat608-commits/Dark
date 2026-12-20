import { randomUUID } from 'node:crypto'
import { get } from '@vercel/blob'
import { and, eq } from 'drizzle-orm'
import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { orderItems, orders, products } from '@/lib/db/schema'
import { isValidAccessToken, refreshPesapalOrder } from '@/lib/pesapal'

export const runtime = 'nodejs'

export async function GET(request: NextRequest, context: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await context.params
  const token = request.nextUrl.searchParams.get('token') ?? ''
  const productId = request.nextUrl.searchParams.get('productId') ?? ''
  if (!/^[0-9a-f-]{36}$/i.test(orderId) || !/^[0-9a-f-]{36}$/i.test(productId)) {
    return new Response('Not found', { status: 404 })
  }

  const [order] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1)
  if (!order || !isValidAccessToken(token, order.accessTokenHash)) return new Response('Not found', { status: 404 })

  let payment
  try {
    payment = await refreshPesapalOrder(order)
  } catch {
    return new Response('Payment verification is temporarily unavailable.', { status: 503 })
  }
  if (!payment.verified) return new Response('Payment is not verified.', { status: 403 })

  const [item] = await db
    .select({ path: products.apkPath, slug: products.slug })
    .from(orderItems)
    .innerJoin(products, eq(products.id, orderItems.productId))
    .where(and(eq(orderItems.orderId, orderId), eq(orderItems.productId, productId)))
    .limit(1)
  if (!item || !item.path.startsWith('apps/')) return new Response('Not found', { status: 404 })

  try {
    const blob = await get(item.path, { access: 'private' })
    if (!blob || blob.statusCode !== 200) return new Response('File not found.', { status: 404 })
    const filename = `${item.slug.replace(/[^a-z0-9_-]/gi, '-')}.apk`
    return new Response(blob.stream, {
      headers: {
        'Content-Type': 'application/vnd.android.package-archive',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Content-Length': String(blob.blob.size),
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
        'X-Download-Token': randomUUID(),
      },
    })
  } catch {
    return new Response('File delivery is temporarily unavailable.', { status: 503 })
  }
}
