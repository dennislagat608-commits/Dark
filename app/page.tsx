import { desc, eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { products } from '@/lib/db/schema'
import { Storefront } from '@/components/storefront'

export const dynamic = 'force-dynamic'

export default async function HomePage() {
  const catalog = await db
    .select({
      id: products.id,
      slug: products.slug,
      name: products.name,
      description: products.description,
      category: products.category,
      version: products.version,
      maker: products.maker,
      priceKes: products.priceKes,
    })
    .from(products)
    .where(eq(products.status, 'published'))
    .orderBy(desc(products.createdAt))

  return <Storefront products={catalog} />
}
