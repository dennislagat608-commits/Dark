import { handleUpload } from '@vercel/blob/client'
import { NextRequest } from 'next/server'
import { isTrustedAppOrigin, requireAdminRequest } from '@/lib/admin'

export const runtime = 'nodejs'

export async function POST(request: NextRequest) {
  const session = await requireAdminRequest(request)
  if (session instanceof Response) return session
  if (!(await isTrustedAppOrigin(request))) return Response.json({ error: 'Forbidden' }, { status: 403 })

  try {
    const body = await request.json()
    const result = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname) => {
        if (!/^apps\/[A-Za-z0-9][A-Za-z0-9._-]{0,180}\.apk$/i.test(pathname)) {
          throw new Error('Invalid APK destination')
        }
        return {
          allowedContentTypes: ['application/vnd.android.package-archive', 'application/octet-stream'],
          maximumSizeInBytes: 200 * 1024 * 1024,
          addRandomSuffix: true,
          tokenPayload: JSON.stringify({ adminUserId: session.user.id }),
        }
      },
      onUploadCompleted: async () => undefined,
    })
    return Response.json(result)
  } catch {
    return Response.json({ error: 'The private upload could not be authorized.' }, { status: 400 })
  }
}
