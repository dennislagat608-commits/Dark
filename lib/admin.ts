import { eq, sql } from 'drizzle-orm'
import { headers } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { user } from '@/lib/db/schema'

let bootstrapTask: Promise<void> | undefined

export async function ensureAdminAccount() {
  if (!bootstrapTask) {
    bootstrapTask = (async () => {
      const email = process.env.ADMIN_EMAIL?.trim().toLowerCase()
      const password = process.env.ADMIN_INITIAL_PASSWORD

      if (!email || !password || password.length < 12) {
        throw new Error('Admin bootstrap settings are missing or invalid')
      }

      const existing = await db
        .select({ id: user.id })
        .from(user)
        .where(sql`lower(${user.email}) = ${email}`)
        .limit(1)

      if (existing.length) return

      try {
        await auth.api.signUpEmail({
          body: {
            email,
            password,
            name: 'TRADINGMAX GAINS Admin',
          },
        })
      } catch {
        const created = await db
          .select({ id: user.id })
          .from(user)
          .where(eq(user.email, email))
          .limit(1)
        if (!created.length) throw new Error('Unable to provision the administrator account')
      }
    })().catch((error) => {
      bootstrapTask = undefined
      throw error
    })
  }

  await bootstrapTask
}

export async function getAdminSession(requestHeaders?: Headers) {
  const session = await auth.api.getSession({
    headers: requestHeaders ?? (await headers()),
  })
  if (!session?.user || session.user.email.toLowerCase() !== process.env.ADMIN_EMAIL?.trim().toLowerCase()) {
    return null
  }
  return session
}

export async function requireAdminRequest(request: Request) {
  const session = await getAdminSession(request.headers)
  if (!session) return Response.json({ error: 'Unauthorized' }, { status: 401 })
  return session
}

export async function requireAdminPage() {
  const session = await getAdminSession()
  if (!session) redirect('/admin/sign-in')
  if (session.user.email.toLowerCase() !== process.env.ADMIN_EMAIL?.trim().toLowerCase()) notFound()
  return session
}

export async function isTrustedAppOrigin(request: Request) {
  const origin = request.headers.get('origin')
  if (!origin || origin === 'null') return false
  const context = await auth.$context
  return context.trustedOrigins.includes(origin)
}
