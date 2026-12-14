"use client"
// One Visual Lab tool. It is a self-contained interactive page, shown in an isolated frame
// (scripts may run inside it, but it cannot reach the app, your login or your data).
import Link from "next/link"
import { useParams } from "next/navigation"
import { useEffect, useState } from "react"
import { ArrowLeft, Loader2 } from "lucide-react"
import { useUser } from "@/firebase"

export default function VisualLabTool() {
  const { id } = useParams<{ id: string }>()
  const { user } = useUser()
  const [html, setHtml] = useState("")
  const [title, setTitle] = useState("")
  const [err, setErr] = useState("")

  useEffect(() => {
    if (!user || !id) return
    let on = true
    ;(async () => {
      try {
        const idToken = await user.getIdToken()
        const res = await fetch("/api/visual-lab", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ idToken, action: "open", id }) })
        const out = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(out.error || "Could not open this tool.")
        const file = await fetch(out.url)
        if (!file.ok) throw new Error("Could not load this tool. Please try again.")
        const text = await file.text()
        if (on) { setTitle(out.title || ""); setHtml(text) }
      } catch (e: any) { if (on) setErr(e?.message || "Could not open this tool.") }
    })()
    return () => { on = false }
  }, [user, id])

  if (err) return (
    <div className="mx-auto max-w-md p-10 text-center">
      <p className="text-sm text-slate-500">{err}</p>
      <Link href="/visual-lab" className="mt-4 inline-block text-sm font-bold text-[#1f3a5f]">Back to Visual Lab</Link>
    </div>
  )
  if (!html) return <div className="flex h-[60vh] items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-[#1f3a5f]" /></div>
  return (
    <div className="mx-auto flex w-full max-w-[1100px] flex-col bg-white" style={{ height: "calc(100dvh - 64px)" }}>
      <Link href="/visual-lab" className="flex shrink-0 items-center gap-2 border-b border-slate-200 px-4 py-2 text-sm font-medium text-[#1f3a5f]">
        <ArrowLeft className="h-4 w-4" /> Visual Lab{title ? <span className="text-slate-400"> / {title}</span> : null}
      </Link>
      <iframe title={title || "Tool"} srcDoc={html} sandbox="allow-scripts" className="min-h-0 w-full flex-1 border-0" />
    </div>
  )
}
