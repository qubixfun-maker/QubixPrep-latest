export const dynamic = 'force-dynamic'
export const maxDuration = 60

import { NextRequest, NextResponse } from 'next/server'
import { getAdminFirestore, getAdminStorageBucket } from '@/lib/firebase-admin'
import { requireAdmin, errorResponse, ApiError } from '@/lib/api-auth'
import { slugify } from '@/lib/top100-docs-server'

/**
 * Admin only. Manages the ready-made Long Answers chapter pages (self-contained HTML files).
 *  action "upload" -> { subjectId, subjectName, part, partOrder, fileName, html }  (same subject + file name again = replaces that chapter)
 *  action "status" -> { id, status: "published" | "hidden" }
 *  action "delete" -> { id }
 *  action "list"   -> everything, for the admin screen
 */
const decode = (s: string) => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/<[^>]+>/g, '').trim()

export async function POST(req: NextRequest) {
  try {
    await requireAdmin(req)
    const body = await req.json()
    const col = getAdminFirestore().collection('longAnswerDocs')
    const { action } = body

    if (action === 'list') {
      const snap = await col.get()
      const docs: any[] = []
      snap.forEach((d) => { const x: any = d.data(); docs.push({ id: d.id, title: x.title, subjectId: x.subjectId, subjectName: x.subjectName, part: x.part, partOrder: x.partOrder || 0, chapter: x.chapter || 0, qCount: x.qCount || 0, status: x.status, sizeBytes: x.sizeBytes || 0 }) })
      docs.sort((a, b) => String(a.subjectName).localeCompare(String(b.subjectName)) || a.partOrder - b.partOrder || a.chapter - b.chapter)
      return NextResponse.json({ docs })
    }

    if (action === 'upload') {
      const { subjectId, subjectName, fileName, html } = body
      const part = String(body.part || '').slice(0, 80)
      const partInfo = String(body.partInfo || '').slice(0, 160)
      const partOrder = Number(body.partOrder) || 0
      if (typeof html !== 'string' || html.length < 500 || !/<html[\s>]/i.test(html)) throw new ApiError('That does not look like an HTML file.', 400)
      if (html.length > 12_000_000) throw new ApiError('File is too large (over 12 MB).', 413)
      if (/<script[\s>]/i.test(html)) throw new ApiError('This file contains a script, which is not allowed.', 400)
      if (!subjectId || typeof subjectId !== 'string' || !subjectName) throw new ApiError('Choose the subject first.', 400)
      const h1 = decode(html.match(/<div class="title"><h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1] || html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1] || '')
      const title = h1.replace(/^Chapter\s*\d+\s*[·.:\-–]\s*/i, '').trim() || decode(html.match(/<title>([\s\S]*?)<\/title>/i)?.[1] || '').replace(/\s*[-–]\s*QubixPrep.*$/i, '') || String(fileName || '').replace(/\.html?$/i, '').replace(/_/g, ' ')
      const chapter = Number((h1.match(/^Chapter\s*(\d+)/i) || String(fileName || '').match(/(?:^|[^a-z])Ch_?(\d+)/i) || [])[1]) || 0
      const qCount = (html.match(/<details class="q"/g) || []).length
      const id = slugify(`la-${subjectId}-${fileName || title}`)
      const storagePath = `longanswers/${subjectId}/${id}.html`
      const buf = Buffer.from(html, 'utf8')
      await getAdminStorageBucket().file(storagePath).save(buf, { contentType: 'text/html; charset=utf-8', resumable: false, metadata: { cacheControl: 'private, max-age=3600' } })
      const prev = await col.doc(id).get()
      await col.doc(id).set({ title, subjectId, subjectName, part, partInfo, partOrder, chapter, qCount, storagePath, sizeBytes: buf.length, status: prev.exists ? (prev.data() as any).status || 'published' : 'published', updatedAt: Date.now() }, { merge: true })
      return NextResponse.json({ ok: true, id, title, chapter, qCount })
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
