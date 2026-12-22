export const dynamic = "force-dynamic"

import { NextRequest, NextResponse } from 'next/server'
import crypto from 'crypto'
import { fulfillOrder, activateSubscription, setSubscriptionStatus } from '@/lib/plan-server'

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text()
    const signature = req.headers.get('x-razorpay-signature')

    const expectedSignature = crypto
      .createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET!)
      .update(rawBody)
      .digest('hex')

    if (signature !== expectedSignature) {
      console.error('[WEBHOOK] Invalid signature')
      return NextResponse.json({ error: 'Invalid signature' }, { status: 400 })
    }

    const event = JSON.parse(rawBody)
    console.log('[WEBHOOK] Event received:', event.event)

    // One-time orders (the Scholar to Clinician upgrade). Safety net if the browser closed after paying.
    if (event.event === 'order.paid') {
      const orderId = event.payload?.order?.entity?.id
      const payId = event.payload?.payment?.entity?.id
      if (orderId && payId) {
        const done = await fulfillOrder(orderId, payId)
        console.log('[WEBHOOK] order.paid', orderId, done.skipped ? 'skipped: ' + done.skipped : done.already ? '(already done)' : '(plan given)')
      }
      return NextResponse.json({ success: true })
    }

    const sub = event.payload?.subscription?.entity
    const pay = event.payload?.payment?.entity
    if (!sub?.id) {
      console.log('[WEBHOOK] Unhandled event type:', event.event)
      return NextResponse.json({ success: true })
    }

    switch (event.event) {
      case 'subscription.activated':
      case 'subscription.charged': {
        const done = await activateSubscription(sub.id, undefined, pay?.id)
        console.log('[WEBHOOK]', event.event, sub.id, done.skipped ? 'skipped: ' + done.skipped : 'plan ' + done.plan)
        break
      }
      // Access is not cut here: it simply ends at planExpiresAt, the end of the month already paid for.
      case 'subscription.cancelled':
      case 'subscription.completed':
      case 'subscription.halted':
      case 'subscription.pending':
      case 'subscription.paused': {
        const uid = sub.notes?.userId
        if (uid) await setSubscriptionStatus(uid, sub.id, String(event.event).replace('subscription.', ''))
        break
      }
      default:
        console.log('[WEBHOOK] Unhandled event type:', event.event)
    }

    return NextResponse.json({ success: true })
  } catch (e: any) {
    console.error('[WEBHOOK] FAILED:', e.message, e.stack)
    return NextResponse.json({ error: e.message }, { status: 500 })
  }
}
