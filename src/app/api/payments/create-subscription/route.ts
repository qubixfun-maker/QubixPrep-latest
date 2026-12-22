export const dynamic = "force-dynamic"

import { NextResponse } from 'next/server'
import Razorpay from 'razorpay'
import { MONTHLY, isActive } from '@/lib/plans'
import { verifyIdToken, readUserPlan } from '@/lib/plan-server'

// Starts a monthly autopay subscription. The browser only says Scholar or Clinician; the plan id and price live on the server.
export async function POST(req: Request) {
  try {
    const { sku: skuId, idToken } = await req.json()
    if ((skuId !== 'basic' && skuId !== 'pro') || !idToken || !(MONTHLY as any)[skuId]) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
    }
    let uid: string
    try { uid = await verifyIdToken(idToken) } catch (e: any) { return NextResponse.json({ error: e.message }, { status: 401 }) }

    const user = await readUserPlan(uid)
    if (user.role === 'admin') return NextResponse.json({ error: 'Admin accounts already have full access.' }, { status: 400 })
    if (isActive(user, Date.now())) return NextResponse.json({ error: 'You already have an active plan.' }, { status: 400 })

    const planId = skuId === 'pro' ? process.env.RAZORPAY_PLAN_PRO : process.env.RAZORPAY_PLAN_BASIC
    if (!planId) return NextResponse.json({ error: 'Monthly plans are not set up on the server yet.' }, { status: 500 })
    if (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET) {
      return NextResponse.json({ error: 'Razorpay credentials not configured on server' }, { status: 500 })
    }
    const razorpay = new Razorpay({ key_id: process.env.RAZORPAY_KEY_ID, key_secret: process.env.RAZORPAY_KEY_SECRET })
    const sub: any = await (razorpay.subscriptions as any).create({
      plan_id: planId,
      total_count: 120,
      quantity: 1,
      customer_notify: 1,
      notes: { userId: uid, sku: skuId },
    })
    return NextResponse.json({ subscriptionId: sub.id })
  } catch (e: any) {
    console.error('[CREATE-SUBSCRIPTION] failed:', e?.message, e?.error || '')
    return NextResponse.json({ error: e?.error?.description || e?.message || 'Something went wrong' }, { status: 500 })
  }
}
