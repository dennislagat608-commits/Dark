import { toNextJsHandler } from 'better-auth/next-js'
import { NextRequest } from 'next/server'
import { auth } from '@/lib/auth'

const handlers = toNextJsHandler(auth)
export const GET = handlers.GET

export async function POST(request: NextRequest) {
  if (new URL(request.url).pathname.split('/').includes('sign-up')) {
    return new Response('Not found', { status: 404 })
  }
  return handlers.POST(request)
}
