"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import JSZip from "jszip"
import { collection, doc } from "firebase/firestore"
import { useUser, useDoc, useCollection, useFirestore } from "@/firebase"
import { Button } from "@/components/ui/button"
import { useToast } from "@/hooks/use-toast"
import { ArrowLeft, Loader2, Lock, Upload, Trash2, Eye, EyeOff, Square, FileDown, Search } from "lucide-react"
import { printChapter, printSubject } from "@/lib/notes-pdf"

type Entry = { id: string; title: string; subjectId: string; subjectName: string; part: string; partOrder: number; order: number; label: string; qCount: number; status: string; sizeBytes: number }
type Job = { name: string; state: "waiting" | "uploading" | "done" | "failed"; msg?: string }
type Item = { name: string; title: string; label: string; part: string; partOrder: number; order: number; qCount?: number; read: () => Promise<string> }

const nice = (s: string) => s.replace(/^\d+[_\-\s]*/, "").replace(/\.html?$/i, "").replace(/_/g, " ").trim()

/** Turns a zip into the list of chapter pages to upload. manifest.json (made with the notes) gives the title, number, part and order of every chapter. */
async function itemsFromZip(file: File): Promise<Item[]> {
  const zip = await JSZip.loadAsync(file)
  const files = Object.values(zip.files).filter((f) => !f.dir && !/(^|\/)__MACOSX\//.test(f.name))
  const mf = files.find((f) => /(^|\/)manifest\.json$/i.test(f.name))
  const base = mf ? mf.name.replace(/manifest\.json$/i, "") : ""
  if (mf) {
    const m = JSON.parse(await mf.async("string"))
    const list: any[] = Array.isArray(m?.chapters) ? m.chapters : []
    const out: Item[] = []
    for (const c of list) {
      const f = zip.file(base + c.file)
      if (!f) continue
      out.push({ name: String(c.file).split("/").pop() || c.file, title: String(c.title || ""), label: String(c.label || ""), part: String(c.part || ""), partOrder: Number(c.partOrder) || 0, order: Number(c.order) || 0, qCount: Number.isFinite(Number(c.qCount)) ? Number(c.qCount) : undefined, read: () => f.async("string") })
    }
    return out.sort((a, b) => a.partOrder - b.partOrder || a.order - b.order)
  }
  // no manifest: every .html file, in file-name order
  return files
    .filter((f) => /\.html?$/i.test(f.name))
    .map((f, i) => ({ name: f.name.split("/").pop() || f.name, title: nice(f.name.split("/").pop() || ""), label: "", part: "", partOrder: 0, order: i + 1, read: () => f.async("string") }))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
}

export default function AdminNoteDocsPage() {
  const { user, loading: authLoading } = useUser()
  const db = useFirestore()
  const { toast } = useToast()
  const profileRef = useMemo(() => (!db || !user ? null : doc(db, "users", user.uid)), [db, user])
  const { data: profile, loading: profileLoading } = useDoc(profileRef)
  const isAdmin = (profile as any)?.role === "admin"
  const subjectsQ = useMemo(() => (!db ? null : collection(db, "subjects")), [db])
  const { data: subjectsData } = useCollection(subjectsQ)
  const subjects = useMemo(() => [...(subjectsData || [])].sort((a: any, b: any) => String(a.name).localeCompare(String(b.name))), [subjectsData])

  const [subjectId, setSubjectId] = useState("")
  const [entries, setEntries] = useState<Entry[] | null>(null)
  const [jobs, setJobs] = useState<Job[]>([])
  const [running, setRunning] = useState(false)
  const stopRef = useRef(false)
  const [pdfBusy, setPdfBusy] = useState<string | null>(null)
  const [pdfMsg, setPdfMsg] = useState("")
  const [q, setQ] = useState("")
  const fileRef = useRef<HTMLInputElement>(null)

  const call = useCallback(async (body: any) => {
    const idToken = await user!.getIdToken()
    const res = await fetch("/api/admin/note-docs", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken}` }, body: JSON.stringify(body) })
    const out = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(out.error || `Failed (${res.status})`)
    return out
  }, [user])

  const load = useCallback(async () => {
    if (!user) return
    try { setEntries((await call({ action: "list" })).docs || []) } catch { setEntries([]) }
  }, [user, call])
  useEffect(() => { if (isAdmin) load() }, [isAdmin, load])

  const upload = async (files: File[]) => {
    const subject: any = subjects.find((s: any) => s.id === subjectId)
    if (!subject) { toast({ title: "Choose the subject first", variant: "destructive" }); return }
    const items: Item[] = []
    try {
      for (const f of files) {
        if (/\.zip$/i.test(f.name)) items.push(...(await itemsFromZip(f)))
        else if (/\.html?$/i.test(f.name)) items.push({ name: f.name, title: nice(f.name), label: "", part: "", partOrder: 0, order: items.length + 1, read: () => f.text() })
      }
    } catch { toast({ title: "Could not open that zip file", variant: "destructive" }); return }
    if (!items.length) { toast({ title: "No chapter pages found", variant: "destructive" }); return }
    stopRef.current = false; setRunning(true)
    setJobs(items.map((i) => ({ name: i.name, state: "waiting" })))
    const set = (i: number, j: Partial<Job>) => setJobs((js) => js.map((x, k) => (k === i ? { ...x, ...j } : x)))
    for (let i = 0; i < items.length; i++) {
      if (stopRef.current) break
      set(i, { state: "uploading" })
      try {
        const it = items[i]
        const out = await call({ action: "upload", subjectId: subject.id, subjectName: subject.name, fileName: it.name, title: it.title, label: it.label, part: it.part, partOrder: it.partOrder, order: it.order, qCount: it.qCount, html: await it.read() })
        set(i, { state: "done", msg: out.title })
      } catch (e: any) { set(i, { state: "failed", msg: e?.message }) }
    }
    setRunning(false)
    if (fileRef.current) fileRef.current.value = ""
    await load()
    toast({ title: "Upload finished" })
  }

  const pdfOne = async (e: Entry) => {
    if (!user || pdfBusy) return
    setPdfBusy(e.id)
    try { await printChapter(user, e) }
    catch (x: any) { toast({ title: "Could not make the PDF", description: x?.message, variant: "destructive" }) }
    finally { setPdfBusy(null) }
  }
  const pdfSubject = async (name: string, list: Entry[]) => {
    if (!user || pdfBusy) return
    setPdfBusy("subject:" + name)
    try { await printSubject(user, name, list, (d, t) => setPdfMsg(d < t ? `Preparing ${d + 1} of ${t}…` : "")) }
    catch (x: any) { toast({ title: "Could not make the PDF", description: x?.message, variant: "destructive" }) }
    finally { setPdfBusy(null); setPdfMsg("") }
  }

  const toggle = async (e: Entry) => {
    try { await call({ action: "status", id: e.id, status: e.status === "published" ? "hidden" : "published" }); await load() }
    catch (x: any) { toast({ title: "Failed", description: x?.message, variant: "destructive" }) }
  }
  const remove = async (e: Entry) => {
    if (!confirm(`Delete "${e.title}"? This removes the page.`)) return
    try { await call({ action: "delete", id: e.id }); await load() }
    catch (x: any) { toast({ title: "Failed", description: x?.message, variant: "destructive" }) }
  }
  const removeSubject = async (name: string, list: Entry[]) => {
    if (!confirm(`Remove ALL ${list.length} uploaded chapters of ${name}? Students will see the old notes for this subject again.`)) return
    for (const e of list) { try { await call({ action: "delete", id: e.id }) } catch {} }
    await load()
  }

  if (authLoading || profileLoading) return <div className="flex h-[60vh] items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
  if (!isAdmin) return <div className="mx-auto max-w-md p-10 text-center"><Lock className="mx-auto mb-3 h-8 w-8 text-muted-foreground" /><p className="text-sm text-muted-foreground">Admins only.</p></div>

  const done = jobs.filter((j) => j.state === "done").length
  const failed = jobs.filter((j) => j.state === "failed").length
  const bySubject = new Map<string, Entry[]>()
  const fullBySubject = new Map<string, Entry[]>()
  ;(entries || []).forEach((e) => fullBySubject.set(e.subjectName, [...(fullBySubject.get(e.subjectName) || []), e]))
  const needle = q.trim().toLowerCase()
  const shown = (entries || []).filter((e) => !needle || [e.title, e.subjectName, e.part, e.label, e.label ? "ch " + e.label : ""].join(" ").toLowerCase().includes(needle))
  shown.forEach((e) => bySubject.set(e.subjectName, [...(bySubject.get(e.subjectName) || []), e]))

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-4 md:p-8">
      <div className="flex items-center gap-3">
        <Link href="/admin"><Button variant="ghost" size="icon" className="rounded-full"><ArrowLeft className="h-5 w-5" /></Button></Link>
        <div>
          <h1 className="text-2xl font-bold">Rapid Revision Notes: upload chapter pages</h1>
          <p className="text-sm text-muted-foreground">Upload the zip for a subject (a big subject may come as two or more zips: choose them together). Students see these chapters in Rapid Revision Notes for that subject; subjects you have not uploaded keep the old notes. Uploading a chapter again replaces it.</p>
        </div>
      </div>

      <div className="space-y-3 rounded-2xl border bg-card p-4">
        <label className="block text-sm font-bold">Subject of this zip</label>
        <select value={subjectId} onChange={(e) => setSubjectId(e.target.value)} disabled={running} className="w-full rounded-lg border bg-background px-3 py-2 text-sm">
          <option value="">Choose a subject…</option>
          {subjects.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <input ref={fileRef} type="file" accept=".zip,.html,.htm" multiple disabled={running} className="hidden" onChange={(e) => upload(Array.from(e.target.files || []))} />
        <div className="flex flex-wrap items-center gap-2">
          <Button disabled={running || !subjectId} onClick={() => fileRef.current?.click()} className="rounded-lg gap-2"><Upload className="h-4 w-4" /> Choose the zip</Button>
          {running && <Button variant="outline" onClick={() => { stopRef.current = true }} className="rounded-lg gap-2"><Square className="h-4 w-4" /> Stop</Button>}
          {jobs.length > 0 && <span className="text-sm font-semibold">{done}/{jobs.length} uploaded{failed ? `, ${failed} failed` : ""}</span>}
        </div>
        {jobs.length > 0 && (
          <ul className="max-h-64 space-y-1 overflow-auto text-xs">
            {jobs.map((j) => (
              <li key={j.name} className={j.state === "failed" ? "text-red-600" : j.state === "done" ? "text-emerald-700" : "text-muted-foreground"}>
                {j.state === "uploading" ? "⏳" : j.state === "done" ? "✓" : j.state === "failed" ? "✗" : "·"} {j.name}{j.msg ? ` — ${j.msg}` : ""}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="space-y-4">
        <h2 className="text-sm font-black uppercase tracking-widest text-primary">Uploaded chapters {entries ? `(${entries.length})` : ""}</h2>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search chapters, subjects or parts…" className="w-full rounded-lg border bg-background py-2 pl-9 pr-3 text-sm" />
          </div>
          {needle && <span className="text-xs text-muted-foreground">{shown.length} of {entries?.length || 0} chapters</span>}
          {needle && shown.length > 0 && (
            <Button size="sm" variant="outline" className="gap-1" disabled={!!pdfBusy} onClick={() => pdfSubject("Search results - " + q.trim(), shown)}>
              {pdfBusy?.startsWith("subject:Search results") ? <Loader2 className="h-3 w-3 animate-spin" /> : <FileDown className="h-3 w-3" />}
              {pdfBusy?.startsWith("subject:Search results") && pdfMsg ? pdfMsg : "Download " + shown.length + " results as one PDF"}
            </Button>
          )}
        </div>
        <p className="text-xs text-muted-foreground">PDF: tap the download icon on a chapter, or “Complete notes PDF” for a whole subject. A print window opens; choose <b>Save as PDF</b> as the destination.</p>
        {entries === null && <Loader2 className="h-5 w-5 animate-spin text-primary" />}
        {entries?.length === 0 && <p className="text-sm text-muted-foreground">Nothing uploaded yet. Every subject shows the old notes.</p>}
        {needle && entries && entries.length > 0 && shown.length === 0 && <p className="text-sm text-muted-foreground">No chapters match your search.</p>}
        {Array.from(bySubject.entries()).map(([name, list]) => (
          <div key={name} className="space-y-2">
            <div className="flex items-center gap-3">
              <h3 className="flex-1 font-bold">{name} <span className="text-xs font-normal text-muted-foreground">· {list.length} chapters</span></h3>
              <Button size="sm" variant="outline" className="gap-1" disabled={!!pdfBusy} onClick={() => pdfSubject(name, fullBySubject.get(name) || list)}>{pdfBusy === "subject:" + name ? <Loader2 className="h-3 w-3 animate-spin" /> : <FileDown className="h-3 w-3" />}{pdfBusy === "subject:" + name && pdfMsg ? pdfMsg : "Complete notes PDF"}</Button>
              <Button size="sm" variant="ghost" className="text-destructive" onClick={() => removeSubject(name, list)}>Remove all</Button>
            </div>
            {list.map((e) => (
              <div key={e.id} className="flex items-center gap-3 rounded-xl border bg-card px-3 py-2 text-sm">
                <span className="w-10 shrink-0 text-xs font-bold text-muted-foreground">{e.label ? `Ch ${e.label}` : "–"}</span>
                <span className={`min-w-0 flex-1 truncate ${e.status === "published" ? "" : "text-muted-foreground line-through"}`}>{e.title}</span>
                <span className="hidden shrink-0 text-xs text-muted-foreground sm:inline">{e.part}</span>
                <Link href={`/notes/sheet/${e.id}`} className="shrink-0 text-xs font-bold text-primary">Open</Link>
                <Button size="icon" variant="ghost" className="h-8 w-8" disabled={!!pdfBusy} onClick={() => pdfOne(e)} aria-label="Download as PDF">{pdfBusy === e.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />}</Button>
                <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => toggle(e)} aria-label={e.status === "published" ? "Hide from students" : "Show to students"}>{e.status === "published" ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}</Button>
                <Button size="icon" variant="ghost" className="h-8 w-8 text-destructive" onClick={() => remove(e)} aria-label="Delete"><Trash2 className="h-4 w-4" /></Button>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}
