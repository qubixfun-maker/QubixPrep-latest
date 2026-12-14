"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { doc } from "firebase/firestore"
import { useUser, useDoc, useFirestore } from "@/firebase"
import { Button } from "@/components/ui/button"
import { useToast } from "@/hooks/use-toast"
import { ArrowLeft, Loader2, Lock, Upload, Trash2, Eye, EyeOff } from "lucide-react"

type Tool = { id: string; title: string; subtitle: string; subject: string; order: number; status: string; sizeBytes: number }

export default function AdminVisualLabPage() {
  const { user, loading: authLoading } = useUser()
  const db = useFirestore()
  const { toast } = useToast()
  const profileRef = useMemo(() => (!db || !user ? null : doc(db, "users", user.uid)), [db, user])
  const { data: profile, loading: profileLoading } = useDoc(profileRef)
  const isAdmin = (profile as any)?.role === "admin"
  const [tools, setTools] = useState<Tool[] | null>(null)
  const [title, setTitle] = useState("")
  const [subtitle, setSubtitle] = useState("")
  const [subject, setSubject] = useState("")
  const [order, setOrder] = useState("1")
  const [busy, setBusy] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const call = useCallback(async (body: any) => {
    const idToken = await user!.getIdToken()
    const res = await fetch("/api/admin/visual-lab", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken}` }, body: JSON.stringify(body) })
    const out = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(out.error || `Failed (${res.status})`)
    return out
  }, [user])
  const load = useCallback(async () => {
    if (!user) return
    try { setTools((await call({ action: "list" })).tools || []) } catch { setTools([]) }
  }, [user, call])
  useEffect(() => { if (isAdmin) load() }, [isAdmin, load])

  const upload = async (file: File) => {
    if (!title.trim()) { toast({ title: "Type the tool name first", variant: "destructive" }); return }
    setBusy(true)
    try {
      const html = await file.text()
      await call({ action: "upload", title, subtitle, subject, order: Number(order) || 0, fileName: file.name, html })
      toast({ title: "Uploaded", description: title })
      setTitle(""); setSubtitle(""); setSubject("")
      await load()
    } catch (e: any) { toast({ title: "Upload failed", description: e?.message, variant: "destructive" }) }
    setBusy(false)
    if (fileRef.current) fileRef.current.value = ""
  }
  const act = async (body: any) => { try { await call(body); await load() } catch (e: any) { toast({ title: "Failed", description: e?.message, variant: "destructive" }) } }

  if (authLoading || profileLoading) return <div className="flex h-[60vh] items-center justify-center"><Loader2 className="h-8 w-8 animate-spin" /></div>
  if (!isAdmin) return <div className="p-10 text-center text-sm text-muted-foreground"><Lock className="mx-auto mb-2 h-6 w-6" />Admins only.</div>

  const inp = "w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
  return (
    <div className="mx-auto max-w-2xl space-y-5 p-4">
      <Link href="/admin" className="inline-flex items-center gap-1 text-sm text-muted-foreground"><ArrowLeft className="h-4 w-4" /> Admin</Link>
      <h1 className="text-2xl font-bold">Visual Lab: upload tools</h1>
      <p className="text-sm text-muted-foreground">One tool at a time. The tool with the lowest order number is free for everyone; the rest need a paid plan. Uploading the same name again replaces it.</p>
      <div className="space-y-2 rounded-2xl border bg-white p-4">
        <input className={inp} placeholder="Tool name (e.g. Pathway Maps)" value={title} onChange={(e) => setTitle(e.target.value)} />
        <input className={inp} placeholder="One line about it (optional)" value={subtitle} onChange={(e) => setSubtitle(e.target.value)} />
        <div className="flex gap-2">
          <input className={inp} placeholder="Subject (e.g. Biochemistry)" value={subject} onChange={(e) => setSubject(e.target.value)} />
          <input className={inp + " max-w-[110px]"} type="number" placeholder="Order" value={order} onChange={(e) => setOrder(e.target.value)} />
        </div>
        <input ref={fileRef} type="file" accept=".html,.htm,text/html" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f) }} />
        <Button disabled={busy} onClick={() => fileRef.current?.click()}>{busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}Choose the HTML file</Button>
      </div>
      <div className="space-y-2">
        {!tools && <Loader2 className="h-5 w-5 animate-spin" />}
        {(tools || []).map((t) => (
          <div key={t.id} className="flex items-center gap-2 rounded-xl border bg-white p-3">
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-semibold">{t.order}. {t.title} <span className="font-normal text-muted-foreground">{t.subject}</span></div>
              <div className="text-xs text-muted-foreground">{t.status} · {(t.sizeBytes / 1e6).toFixed(1)} MB</div>
            </div>
            <Button size="icon" variant="ghost" onClick={() => act({ action: "status", id: t.id, status: t.status === "published" ? "hidden" : "published" })}>{t.status === "published" ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}</Button>
            <Button size="icon" variant="ghost" onClick={() => { if (confirm(`Delete ${t.title}?`)) act({ action: "delete", id: t.id }) }}><Trash2 className="h-4 w-4" /></Button>
          </div>
        ))}
      </div>
    </div>
  )
}
