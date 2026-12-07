"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import JSZip from "jszip"
import { collection, doc } from "firebase/firestore"
import { useUser, useDoc, useCollection, useFirestore } from "@/firebase"
import { Button } from "@/components/ui/button"
import { useToast } from "@/hooks/use-toast"
import { ArrowLeft, Loader2, Lock, Upload, Trash2, Eye, EyeOff, Square } from "lucide-react"

type Entry = { id: string; title: string; subjectId: string; subjectName: string; part: string; partOrder: number; chapter: number; qCount: number; status: string; sizeBytes: number }
type Job = { name: string; state: "waiting" | "uploading" | "done" | "failed"; msg?: string }
type Item = { name: string; part: string; partInfo: string; partOrder: number; read: () => Promise<string> }

const nice = (s: string) => s.replace(/^\d+[_\-\s]*/, "").replace(/_/g, " ").trim()

/** Turns a zip (or loose files) into the list of chapter pages to upload. index.html, when present, gives the part names, order and author line. */
async function itemsFromZip(file: File): Promise<Item[]> {
  const zip = await JSZip.loadAsync(file)
  const entries = Object.values(zip.files).filter((f) => !f.dir && /\.html?$/i.test(f.name) && !/(^|\/)__MACOSX\//.test(f.name))
  const info: Record<string, { name: string; info: string; order: number }> = {}
  const index = entries.find((f) => /(^|\/)index\.html?$/i.test(f.name))
  if (index) {
    const d = new DOMParser().parseFromString(await index.async("string"), "text/html")
    Array.from(d.querySelectorAll("details.sd")).forEach((sd, i) => {
      const href = sd.querySelector("a.ch")?.getAttribute("href") || ""
      const folder = href.split("/").slice(-2, -1)[0]
      if (!folder) return
      info[folder] = { name: sd.querySelector("summary.sec > span")?.textContent?.trim() || nice(folder), info: sd.querySelector("summary.sec > em")?.textContent?.trim() || "", order: i + 1 }
    })
  }
  return entries
    .filter((f) => !/(^|\/)index\.html?$/i.test(f.name))
    .map((f) => {
      const parts = f.name.split("/")
      const folder = parts.length > 1 ? parts[parts.length - 2] : ""
      const m = folder.match(/^(\d+)/)
      const meta = info[folder]
      return { name: parts[parts.length - 1], part: meta?.name || (folder ? nice(folder) : ""), partInfo: meta?.info || "", partOrder: meta?.order || (m ? Number(m[1]) : 0), read: () => f.async("string") }
    })
    .sort((a, b) => a.partOrder - b.partOrder || a.name.localeCompare(b.name, undefined, { numeric: true }))
}

export default function AdminLongAnswerDocsPage() {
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
  const fileRef = useRef<HTMLInputElement>(null)

  const call = useCallback(async (body: any) => {
    const idToken = await user!.getIdToken()
    const res = await fetch("/api/admin/la-docs", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken}` }, body: JSON.stringify(body) })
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
    let items: Item[] = []
    try {
      for (const f of files) {
        if (/\.zip$/i.test(f.name)) items.push(...(await itemsFromZip(f)))
        else if (/\.html?$/i.test(f.name)) items.push({ name: f.name, part: "", partInfo: "", partOrder: 0, read: () => f.text() })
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
        const out = await call({ action: "upload", subjectId: subject.id, subjectName: subject.name, part: items[i].part, partInfo: items[i].partInfo, partOrder: items[i].partOrder, fileName: items[i].name, html: await items[i].read() })
        set(i, { state: "done", msg: `${out.title} (${out.qCount} questions)` })
      } catch (e: any) { set(i, { state: "failed", msg: e?.message }) }
    }
    setRunning(false)
    if (fileRef.current) fileRef.current.value = ""
    await load()
    toast({ title: "Upload finished" })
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
    if (!confirm(`Remove ALL ${list.length} uploaded chapters of ${name}? Students will see the old Long Answers for this subject again.`)) return
    for (const e of list) { try { await call({ action: "delete", id: e.id }) } catch {} }
    await load()
  }

  if (authLoading || profileLoading) return <div className="flex h-[60vh] items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
  if (!isAdmin) return <div className="mx-auto max-w-md p-10 text-center"><Lock className="mx-auto mb-3 h-8 w-8 text-muted-foreground" /><p className="text-sm text-muted-foreground">Admins only.</p></div>

  const done = jobs.filter((j) => j.state === "done").length
  const failed = jobs.filter((j) => j.state === "failed").length
  const bySubject = new Map<string, Entry[]>()
  ;(entries || []).forEach((e) => bySubject.set(e.subjectName, [...(bySubject.get(e.subjectName) || []), e]))

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-4 md:p-8">
      <div className="flex items-center gap-3">
        <Link href="/admin"><Button variant="ghost" size="icon" className="rounded-full"><ArrowLeft className="h-5 w-5" /></Button></Link>
        <div>
          <h1 className="text-2xl font-bold">Long Answers: upload chapter pages</h1>
          <p className="text-sm text-muted-foreground">Upload the zip for a subject. Students see these pages in Long Answers for that subject; subjects you have not uploaded keep the old answers. Uploading a chapter again replaces it.</p>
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
        {entries === null && <Loader2 className="h-5 w-5 animate-spin text-primary" />}
        {entries?.length === 0 && <p className="text-sm text-muted-foreground">Nothing uploaded yet. Every subject shows the old Long Answers.</p>}
        {Array.from(bySubject.entries()).map(([name, list]) => (
          <div key={name} className="space-y-2">
            <div className="flex items-center gap-3">
              <h3 className="flex-1 font-bold">{name} <span className="text-xs font-normal text-muted-foreground">· {list.length} chapters</span></h3>
              <Button size="sm" variant="ghost" className="text-destructive" onClick={() => removeSubject(name, list)}>Remove all</Button>
            </div>
            {list.map((e) => (
              <div key={e.id} className="flex items-center gap-3 rounded-xl border bg-card px-3 py-2 text-sm">
                <span className="w-10 shrink-0 text-xs font-bold text-muted-foreground">{e.chapter ? `Ch ${e.chapter}` : "–"}</span>
                <span className={`min-w-0 flex-1 truncate ${e.status === "published" ? "" : "text-muted-foreground line-through"}`}>{e.title}</span>
                <span className="hidden shrink-0 text-xs text-muted-foreground sm:inline">{e.part} · {e.qCount} Qs</span>
                <Link href={`/long-answers/sheet/${e.id}`} className="shrink-0 text-xs font-bold text-primary">Open</Link>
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
