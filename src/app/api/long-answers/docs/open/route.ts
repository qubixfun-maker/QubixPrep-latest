export const dynamic = 'force-dynamic'
export const maxDuration = 30

import { NextRequest, NextResponse } from 'next/server'
import { getAdminFirestore } from '@/lib/firebase-admin'
import { signStoragePath } from '@/lib/quickcards/server'
import { getMember, DocError } from '@/lib/top100-docs-server'

/** Link to one uploaded Long Answers chapter. The plan check happens here: free members may open only the first chapter of a subject. */
export async function POST(req: NextRequest) {
  try {
    const { idToken, id } = await req.json()
    if (!id || typeof id !== 'string') throw new DocError(400, 'Missing chapter.')
    const m = await getMember(idToken)
    const col = getAdminFirestore().collection('longAnswerDocs')
    const snap = await col.doc(id).get()
    const x: any = snap.data()
    if (!snap.exists || !x?.storagePath || (x.status !== 'published' && !m.isAdmin)) throw new DocError(404, 'Chapter not found.')
    if (!m.paid) {
      const all = await col.where('subjectId', '==', x.subjectId).get()
      const list: any[] = []
      all.forEach((d) => { const y: any = d.data(); if (y.status === 'published') list.push({ id: d.id, partOrder: y.partOrder || 0, chapter: y.chapter || 0, title: y.title || '' }) })
      list.sort((a, b) => a.partOrder - b.partOrder || a.chapter - b.chapter || a.title.localeCompare(b.title))
      if (!list.length || list[0].id !== id) throw new DocError(403, 'The first chapter of every subject is free. Subscribe to unlock all long answers.')
    }
    return NextResponse.json({ url: await signStoragePath(x.storagePath), title: x.title, subjectId: x.subjectId, subjectName: x.subjectName || '', email: m.isAdmin ? null : (m.email || null) })
  } catch (e: any) {
    const status = e instanceof DocError ? e.status : 500
    if (status === 500) console.error('[LA-DOCS-OPEN]', e?.message)
    return NextResponse.json({ error: e?.message || 'Request failed' }, { status })
  }
}
