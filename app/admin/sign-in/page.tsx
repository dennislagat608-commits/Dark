import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { AdminSignIn } from '@/components/admin-sign-in'
import { ensureAdminAccount, getAdminSession } from '@/lib/admin'

export const dynamic = 'force-dynamic'

export default async function AdminSignInPage() {
  await ensureAdminAccount()
  const session = await getAdminSession(await headers())
  if (session) redirect('/admin')
  return <AdminSignIn />
}
