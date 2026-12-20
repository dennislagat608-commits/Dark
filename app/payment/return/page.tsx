import { PaymentReturn } from '@/components/payment-return'

export const dynamic = 'force-dynamic'

export default async function PaymentReturnPage({ searchParams }: { searchParams: Promise<{ orderId?: string; token?: string }> }) {
  const params = await searchParams
  return <PaymentReturn orderId={params.orderId ?? ''} token={params.token ?? ''} />
}
