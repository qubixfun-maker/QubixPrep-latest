export const dynamic = 'force-dynamic'
export const maxDuration = 30

import { NextRequest, NextResponse } from 'next/server'
import { getAdminFirestore } from '@/lib/firebase-admin'
import { getMember, DocError } from '@/lib/top100-docs-server'

/**
 * Long Answers chapters that were uploaded as ready-made pages.
 *  - without subjectId: the ids of the subjects that have uploaded pages (the other subjects keep the old Long Answers)
 *  - with subjectId: that subject's chapters (titles only), with a "locked" flag (free members get the first chapter)
 */
export async function POST(req: NextRequest) {
  try {
    const { idToken, subjectId } = await req.json()
    const m = await getMember(idToken)
    const col = getAdminFirestore().collection('longAnswerDocs')
    if (!subjectId) {
      const snap = await col.get()
      const ids = new Set<string>()
      snap.forEach((d) => { const x: any = d.data(); if (x.subjectId && (x.status === 'published' || m.isAdmin)) ids.add(x.subjectId) })
      return NextResponse.json({ subjects: Array.from(ids) })
    }
    if (typeof subjectId !== 'string') throw new DocError(400, 'Bad request.')
    const snap = await col.where('subjectId', '==', subjectId).get()
    const docs: any[] = []
    snap.forEach((d) => {
      const x: any = d.data()
      if (x.status === 'published' || m.isAdmin) docs.push({ id: d.id, title: x.title, part: x.part || '', partInfo: x.partInfo || '', partOrder: x.partOrder || 0, chapter: x.chapter || 0, qCount: x.qCount || 0, status: x.status })
    })
    docs.sort((a, b) => a.partOrder - b.partOrder || a.chapter - b.chapter || a.title.localeCompare(b.title))
    const out = docs.map((d, i) => ({ ...d, locked: !m.paid && i !== 0 }))
    return NextResponse.json({ docs: out, paid: m.paid })
  } catch (e: any) {
    const status = e instanceof DocError ? e.status : 500
    if (status === 500) console.error('[LA-DOCS-LIST]', e?.message)
    return NextResponse.json({ error: e?.message || 'Request failed' }, { status })
  }
}
