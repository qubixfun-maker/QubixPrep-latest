// Single source of truth for what is sold. Prices are in paise (₹1 = 100 paise).
// The server trusts only this table, never an amount sent by the browser.

export type SkuId = 'basic' | 'pro' | 'upgrade' | 'upgrade_monthly'
export type Sku = { id: SkuId; plan: 'basic' | 'pro'; amount: number; label: string }

// Coupons. "off" is in paise. The browser only sends the code; the server works out the discount.
export const COUPONS: Record<string, { off: number }> = {
  // MED200 is switched off: it took Rs 200 off, which is more than the monthly plans cost.
}

/** Discount in paise for a code on this item (0 if the code is empty or unknown). Never takes the price below Rs 1. */
export function couponOff(code: unknown, sku: { amount: number }): number {
  const c = typeof code === 'string' ? COUPONS[code.trim().toUpperCase()] : undefined
  if (!c) return 0
  return Math.max(0, Math.min(c.off, sku.amount - 100))
}

// Monthly autopay plans. Amounts are in paise and must match the plans created in Razorpay.
export const MONTHLY = {
  basic: { id: 'basic', plan: 'basic', amount: 5900, label: 'Scholar - monthly' },
  pro: { id: 'pro', plan: 'pro', amount: 9900, label: 'Clinician - monthly' },
} as const
export const MONTH_MS = 30 * 24 * 60 * 60 * 1000
export const SUB_GRACE_MS = 2 * 24 * 60 * 60 * 1000 // small cushion so a renewal that is a few hours late does not lock the student out

export const YEAR_MS = 365 * 24 * 60 * 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000

export const SKUS: Record<SkuId, Sku> = {
  basic: { id: 'basic', plan: 'basic', amount: 99900, label: 'Scholar - 1 year' },
  pro: { id: 'pro', plan: 'pro', amount: 149900, label: 'Clinician - 1 year' },
  upgrade: { id: 'upgrade', plan: 'pro', amount: 50000, label: 'Upgrade Scholar to Clinician' },
  upgrade_monthly: { id: 'upgrade_monthly', plan: 'pro', amount: 4000, label: 'Upgrade Scholar to Clinician (monthly plan)' },
}

export type UserPlanInfo = { plan: string; role?: string; planExpiresAt?: number | null; subscriptionId?: string }

export function isActive(u: UserPlanInfo, now: number): boolean {
  return u.plan !== 'free' && (!u.planExpiresAt || u.planExpiresAt > now)
}

/** Returns a message if this user may not buy this item right now, otherwise null. */
export function checkCanBuy(u: UserPlanInfo, sku: Sku, now: number): string | null {
  if (u.role === 'admin') return 'Admin accounts already have full access.'
  const active = isActive(u, now)
  if (sku.id.startsWith('upgrade')) {
    return active && u.plan === 'basic' ? null : 'The upgrade is only for members with an active Scholar plan.'
  }
  if (!active) return null
  const daysLeft = u.planExpiresAt ? (u.planExpiresAt - now) / DAY_MS : Infinity
  if (daysLeft > 30) return 'You already have an active plan.'
  if (sku.id === 'basic' && u.plan === 'pro') return 'You already have the Clinician plan.'
  return null
}

/** What to write on the user after a successful payment. */
export function computeActivation(u: UserPlanInfo, sku: Sku, now: number): { plan: 'basic' | 'pro'; planExpiresAt?: number } {
  if (sku.id.startsWith('upgrade')) {
    return u.planExpiresAt ? { plan: 'pro', planExpiresAt: u.planExpiresAt } : { plan: 'pro' }
  }
  const base = u.planExpiresAt && u.planExpiresAt > now ? u.planExpiresAt : now
  return { plan: sku.plan, planExpiresAt: base + YEAR_MS }
}
