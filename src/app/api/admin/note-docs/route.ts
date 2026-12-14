export const dynamic = 'force-dynamic'
export const maxDuration = 60

import { NextRequest, NextResponse } from 'next/server'
import { getAdminFirestore, getAdminStorageBucket } from '@/lib/firebase-admin'
import { requireAdmin, errorResponse, ApiError } from '@/lib/api-auth'
import { slugify } from '@/lib/top100-docs-server'

/**
 * Admin only. Manages the ready-made Rapid Revision Notes chapter pages (self-contained HTML files, one per chapter).
 *  action "upload" -> { subjectId, subjectName, fileName, html, title, label, part, partOrder, order, qCount }  (same subject + file name again = replaces that chapter)
 *  action "status" -> { id, status: "published" | "hidden" }
 *  action "delete" -> { id }
 *  action "list"   -> everything, for the admin screen
 */
const decode = (s: string) => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/<[^>]+>/g, '').trim()

export async function POST(req: NextRequest) {
  try {
    await requireAdmin(req)
    const body = await req.json()
    const col = getAdminFirestore().collection('noteDocs')
    const { action } = body

    if (action === 'list') {
      const snap = await col.get()
      const docs: any[] = []
      snap.forEach((d) => { const x: any = d.data(); docs.push({ id: d.id, title: x.title, subjectId: x.subjectId, subjectName: x.subjectName, part: x.part, partOrder: x.partOrder || 0, order: x.order || 0, label: x.label || '', qCount: x.qCount || 0, status: x.status, sizeBytes: x.sizeBytes || 0 }) })
      docs.sort((a, b) => String(a.subjectName).localeCompare(String(b.subjectName)) || a.partOrder - b.partOrder || a.order - b.order)
      return NextResponse.json({ docs })
    }

    if (action === 'upload') {
      const { subjectId, subjectName, fileName, html } = body
      const part = String(body.part || '').slice(0, 120)
      const partOrder = Number(body.partOrder) || 0
      const order = Number(body.order) || 0
      const label = String(body.label || '').slice(0, 20)
      if (typeof html !== 'string' || html.length < 500 || !/<html[\s>]/i.test(html)) throw new ApiError('That does not look like an HTML file.', 400)
      if (html.length > 12_000_000) throw new ApiError('File is too large (over 12 MB).', 413)
      if (/<script[\s>]/i.test(html)) throw new ApiError('This file contains a script, which is not allowed.', 400)
      if (!subjectId || typeof subjectId !== 'string' || !subjectName) throw new ApiError('Choose the subject first.', 400)
      const fromH1 = decode(html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1] || '')
      const title = String(body.title || '').trim().slice(0, 200) || fromH1 || String(fileName || '').replace(/\.html?$/i, '').replace(/^\d+[_\-\s]*/, '').replace(/_/g, ' ')
      const qCount = Number.isFinite(Number(body.qCount)) ? Number(body.qCount) : (html.match(/class="q"/g) || []).length
      const id = slugify(`note-${subjectId}-${fileName || title}`)
      const storagePath = `notedocs/${subjectId}/${id}.html`
      const buf = Buffer.from(html, 'utf8')
      await getAdminStorageBucket().file(storagePath).save(buf, { contentType: 'text/html; charset=utf-8', resumable: false, metadata: { cacheControl: 'private, max-age=3600' } })
      const prev = await col.doc(id).get()
      await col.doc(id).set({ title, subjectId, subjectName, part, partOrder, order, label, qCount, storagePath, sizeBytes: buf.length, status: prev.exists ? (prev.data() as any).status || 'published' : 'published', updatedAt: Date.now() }, { merge: true })
      return NextResponse.json({ ok: true, id, title, qCount })
    }

    if (action === 'status') {
      if (!body.id || (body.status !== 'published' && body.status !== 'hidden')) throw new ApiError('Bad request.', 400)
      await col.doc(body.id).update({ status: body.status })
      return NextResponse.json({ ok: true })
    }

    if (action === 'delete') {
      if (!body.id) throw new ApiError('Missing id.', 400)
      const snap = await col.doc(body.id).get()
      const path = (snap.data() as any)?.storagePath
      if (path) await getAdminStorageBucket().file(path).delete({ ignoreNotFound: true })
      await col.doc(body.id).delete()
      return NextResponse.json({ ok: true })
    }

    throw new ApiError('Unknown action.', 400)
  } catch (e: any) {
    return errorResponse(e)
  }
}
