export const dynamic = "force-dynamic"

import { NextResponse } from 'next/server'
import crypto from 'crypto'
import { verifyIdToken, activateSubscription } from '@/lib/plan-server'

// Called by the browser right after the first payment. The webhook does the same later, so a closed tab never loses a plan.
export async function POST(req: Request) {
  try {
    const { razorpay_payment_id, razorpay_subscription_id, razorpay_signature, idToken } = await req.json()
    if (!razorpay_payment_id || !razorpay_subscription_id || !razorpay_signature || !idToken) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
    }
    let uid: string
    try { uid = await verifyIdToken(idToken) } catch (e: any) { return NextResponse.json({ error: e.message }, { status: 401 }) }

    const expected = crypto
      .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET!)
      .update(razorpay_payment_id + '|' + razorpay_subscription_id)
      .digest('hex')
    const a = Buffer.from(expected)
    const b = Buffer.from(String(razorpay_signature))
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return NextResponse.json({ error: 'Invalid signature' }, { status: 400 })
    }

    const done = await activateSubscription(razorpay_subscription_id, uid, razorpay_payment_id)
    if (done.skipped) return NextResponse.json({ error: done.skipped }, { status: 400 })
    return NextResponse.json({ success: true, plan: done.plan })
  } catch (e: any) {
    console.error('[VERIFY-SUBSCRIPTION] failed:', e?.message)
    return NextResponse.json({ error: e?.message || 'Something went wrong' }, { status: 500 })
  }
}
