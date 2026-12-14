export const dynamic = 'force-dynamic'
export const maxDuration = 30

import { NextRequest, NextResponse } from 'next/server'
import { getAdminFirestore } from '@/lib/firebase-admin'
import { signStoragePath } from '@/lib/quickcards/server'
import { getMember, DocError } from '@/lib/top100-docs-server'

/** Visual Lab tools. action "list" gives the cards; action "open" gives a link to one tool. The first tool (lowest order) is free, the rest need a paid plan. */
export async function POST(req: NextRequest) {
  try {
    const { idToken, action, id } = await req.json()
    const m = await getMember(idToken)
    const snap = await getAdminFirestore().collection('visualLab').get()
    const all: any[] = []
    snap.forEach((d) => { const x: any = d.data(); if (x.status === 'published' || m.isAdmin) all.push({ id: d.id, ...x }) })
    all.sort((a, b) => (a.order || 0) - (b.order || 0) || String(a.title).localeCompare(String(b.title)))
    if (action === 'open') {
      const i = all.findIndex((t) => t.id === id)
      if (i < 0 || !all[i].storagePath) throw new DocError(404, 'Tool not found.')
      if (!m.paid && i !== 0) throw new DocError(403, 'The first Visual Lab tool is free. Subscribe to unlock the rest.')
      return NextResponse.json({ url: await signStoragePath(all[i].storagePath), title: all[i].title })
    }
    const tools = all.map((t, i) => ({ id: t.id, title: t.title, subtitle: t.subtitle || '', subject: t.subject || '', locked: !m.paid && i !== 0 }))
    return NextResponse.json({ tools, paid: m.paid })
  } catch (e: any) {
    const status = e instanceof DocError ? e.status : 500
    if (status === 500) console.error('[VISUAL-LAB]', e?.message)
    return NextResponse.json({ error: e?.message || 'Request failed' }, { status })
  }
}
