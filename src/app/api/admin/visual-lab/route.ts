export const dynamic = 'force-dynamic'
export const maxDuration = 60

import { NextRequest, NextResponse } from 'next/server'
import { getAdminFirestore, getAdminStorageBucket } from '@/lib/firebase-admin'
import { requireAdmin, errorResponse, ApiError } from '@/lib/api-auth'
import { slugify } from '@/lib/top100-docs-server'

/** Admin only. Visual Lab tools (self-contained interactive HTML files).
 *  upload -> { title, subtitle, subject, order, fileName, html }  (same title again = replaces that tool)
 *  status -> { id, status: "published" | "hidden" } | delete -> { id } | list */
export async function POST(req: NextRequest) {
  try {
    await requireAdmin(req)
    const body = await req.json()
    const col = getAdminFirestore().collection('visualLab')
    const { action } = body
    if (action === 'list') {
      const snap = await col.get()
      const tools: any[] = []
      snap.forEach((d) => { const x: any = d.data(); tools.push({ id: d.id, title: x.title, subtitle: x.subtitle || '', subject: x.subject || '', order: x.order || 0, status: x.status, sizeBytes: x.sizeBytes || 0 }) })
      tools.sort((a, b) => a.order - b.order || String(a.title).localeCompare(String(b.title)))
      return NextResponse.json({ tools })
    }
    if (action === 'upload') {
      const { html } = body
      const title = String(body.title || '').trim().slice(0, 120)
      if (!title) throw new ApiError('Type the tool name first.', 400)
      if (typeof html !== 'string' || html.length < 500 || !/<html[\s>]/i.test(html)) throw new ApiError('That does not look like an HTML file.', 400)
      if (html.length > 14_000_000) throw new ApiError('File is too large (over 14 MB).', 413)
      if (/<script[^>]+\ssrc\s*=/i.test(html)) throw new ApiError('This file loads a script from outside. Use a self-contained file.', 400)
      const id = slugify(`vl-${title}`)
      const storagePath = `visuallab/${id}.html`
      const buf = Buffer.from(html, 'utf8')
      await getAdminStorageBucket().file(storagePath).save(buf, { contentType: 'text/html; charset=utf-8', resumable: false, metadata: { cacheControl: 'private, max-age=3600' } })
      const prev = await col.doc(id).get()
      await col.doc(id).set({ title, subtitle: String(body.subtitle || '').slice(0, 200), subject: String(body.subject || '').slice(0, 60), order: Number(body.order) || 0, storagePath, sizeBytes: buf.length, status: prev.exists ? (prev.data() as any).status || 'published' : 'published', updatedAt: Date.now() }, { merge: true })
      return NextResponse.json({ ok: true, id })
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
