import { desc } from 'drizzle-orm'
import { AdminDashboard } from '@/components/admin-dashboard'
import { requireAdminPage } from '@/lib/admin'
import { db } from '@/lib/db'
import { products } from '@/lib/db/schema'

export const dynamic = 'force-dynamic'

export default async function AdminPage() {
  const session = await requireAdminPage()
  const catalog = await db
    .select({
      id: products.id,
      name: products.name,
      category: products.category,
      priceKes: products.priceKes,
      version: products.version,
      status: products.status,
      createdAt: products.createdAt,
    })
    .from(products)
    .orderBy(desc(products.createdAt))

  return <AdminDashboard email={session.user.email} products={catalog} />
}
