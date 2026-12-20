import { randomUUID } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { isTrustedAppOrigin, requireAdminRequest } from '@/lib/admin'
import { db } from '@/lib/db'
import { products } from '@/lib/db/schema'

export const runtime = 'nodejs'

const createProduct = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().min(12).max(240),
  category: z.enum(['Productivity', 'Creative', 'Tools']),
  version: z.string().trim().min(1).max(30).regex(/^[A-Za-z0-9.+_-]+$/),
  maker: z.string().trim().min(2).max(80),
  priceKes: z.union([z.literal(50), z.literal(100)]),
  apkPath: z.string().regex(/^apps\/[A-Za-z0-9][A-Za-z0-9._-]{0,180}\.apk$/i),
  apkSizeBytes: z.number().int().positive().max(200 * 1024 * 1024),
}).strict()

function slugify(value: string) {
  return value.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'app'
}

export async function POST(request: Request) {
  const session = await requireAdminRequest(request)
  if (session instanceof Response) return session
  if (!(await isTrustedAppOrigin(request))) return Response.json({ error: 'Forbidden' }, { status: 403 })

  let input: unknown
  try { input = await request.json() } catch { return Response.json({ error: 'Invalid app details.' }, { status: 400 }) }
  const parsed = createProduct.safeParse(input)
  if (!parsed.success) return Response.json({ error: 'Check the app details and uploaded APK.' }, { status: 400 })

  const id = randomUUID()
  const slug = `${slugify(parsed.data.name)}-${id.slice(0, 8)}`
  const [created] = await db.insert(products).values({
    id,
    slug,
    name: parsed.data.name,
    description: parsed.data.description,
    category: parsed.data.category,
    version: parsed.data.version,
    maker: parsed.data.maker,
    priceKes: parsed.data.priceKes,
    apkPath: parsed.data.apkPath,
    apkSizeBytes: parsed.data.apkSizeBytes,
    status: 'published',
    updatedAt: new Date(),
  }).returning({ id: products.id })

  return Response.json({ id: created.id }, { status: 201, headers: { 'Cache-Control': 'no-store' } })
}

export async function PATCH(request: Request) {
  const session = await requireAdminRequest(request)
  if (session instanceof Response) return session
  if (!(await isTrustedAppOrigin(request))) return Response.json({ error: 'Forbidden' }, { status: 403 })

  let body: unknown
  try { body = await request.json() } catch { return Response.json({ error: 'Invalid request.' }, { status: 400 }) }
  const parsed = z.object({ id: z.string().uuid(), status: z.enum(['draft', 'published']) }).strict().safeParse(body)
  if (!parsed.success) return Response.json({ error: 'Invalid listing update.' }, { status: 400 })

  const [updated] = await db.update(products)
    .set({ status: parsed.data.status, updatedAt: new Date() })
    .where(eq(products.id, parsed.data.id))
    .returning({ id: products.id })
  if (!updated) return Response.json({ error: 'Listing not found.' }, { status: 404 })
  return Response.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } })
}
