export const dynamic = "force-dynamic"

import { NextResponse } from 'next/server'
import { SKUS, couponOff } from '@/lib/plans'

// Preview only. The real discount is applied again in /api/payments/create-order.
export async function POST(req: Request) {
  try {
    const { code, sku: skuId } = await req.json()
    const sku = (SKUS as any)[skuId]
    if (!sku) return NextResponse.json({ error: 'Unknown item' }, { status: 400 })
    const off = couponOff(code, sku)
    if (off === 0) return NextResponse.json({ valid: false, error: 'This coupon code is not valid.' }, { status: 200 })
    return NextResponse.json({ valid: true, off, amount: sku.amount - off })
  } catch {
    return NextResponse.json({ valid: false, error: 'Could not check the coupon.' }, { status: 400 })
  }
}
