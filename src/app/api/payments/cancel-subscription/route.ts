export const dynamic = "force-dynamic"

import { NextResponse } from 'next/server'
import Razorpay from 'razorpay'
import { verifyIdToken, setSubscriptionStatus } from '@/lib/plan-server'

export async function POST(req: Request) {
  try {
    const { subscriptionId, idToken } = await req.json()
    if (!subscriptionId || !idToken) return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
    if (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET) {
      return NextResponse.json({ error: 'Razorpay credentials not configured' }, { status: 500 })
    }
    let uid: string
    try { uid = await verifyIdToken(idToken) } catch (e: any) { return NextResponse.json({ error: e.message }, { status: 401 }) }

    const razorpay = new Razorpay({ key_id: process.env.RAZORPAY_KEY_ID, key_secret: process.env.RAZORPAY_KEY_SECRET })
    const sub: any = await razorpay.subscriptions.fetch(subscriptionId)
    if (sub.notes?.userId !== uid) return NextResponse.json({ error: 'This subscription is not on your account.' }, { status: 403 })

    // cancel_at_cycle_end = true: the student keeps access until the month they already paid for ends.
    await razorpay.subscriptions.cancel(subscriptionId, true)
    await setSubscriptionStatus(uid, subscriptionId, 'cancelling').catch(() => {})
    return NextResponse.json({ success: true })
  } catch (error: any) {
    console.error('[CANCEL-SUBSCRIPTION] Failed:', error.message, error.error || error)
    return NextResponse.json({ error: error.error?.description || error.message || 'Something went wrong' }, { status: 500 })
  }
}
