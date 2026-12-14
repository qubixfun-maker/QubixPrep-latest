"use client"
import Link from "next/link"
import { useEffect, useState } from "react"
import { ChevronRight, Loader2, Lock, Pill } from "lucide-react"
import { useUser } from "@/firebase"

type Tool = { id: string; title: string; subtitle: string; subject: string; locked: boolean }

export default function VisualLabPage() {
  const { user } = useUser()
  const [tools, setTools] = useState<Tool[] | null>(null)
  const [err, setErr] = useState("")

  useEffect(() => {
    if (!user) return
    let on = true
    ;(async () => {
      try {
        const idToken = await user.getIdToken()
        const res = await fetch("/api/visual-lab", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ idToken, action: "list" }) })
        const out = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(out.error || "Could not load.")
        if (on) setTools(out.tools || [])
      } catch (e: any) { if (on) { setErr(e?.message || "Could not load."); setTools([]) } }
    })()
    return () => { on = false }
  }, [user])

  const card = "group flex items-center gap-4 rounded-2xl border border-slate-200 bg-white px-4 py-4 shadow-[0_1px_2px_rgba(16,24,40,.04),0_6px_18px_rgba(16,24,40,.04)] transition hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-[0_10px_26px_rgba(31,58,95,.12)]"
  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#b8935a]">Notes</p>
      <h1 className="mt-1 font-serif text-3xl font-semibold tracking-tight text-[#1f3a5f]">Visual Lab</h1>
      <p className="mt-1 text-sm text-slate-500">Atlases, flowcharts, a 3D model and drug charts. Tap a tool to open it.</p>
      {err && <p className="mt-4 text-sm text-red-600">{err}</p>}
      {!tools && <div className="flex h-40 items-center justify-center"><Loader2 className="h-7 w-7 animate-spin text-[#1f3a5f]" /></div>}
      <div className="mt-6 space-y-3">
        {(tools || []).map((t) => (
          <Link key={t.id} href={`/visual-lab/${t.id}`} className={card}>
            <span className="min-w-0 flex-1">
              {t.subject && <span className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#b8935a]">{t.subject}</span>}
              <span className="block font-serif text-lg font-semibold leading-snug text-[#1f3a5f]">{t.title}</span>
              {t.subtitle && <span className="mt-0.5 block text-sm leading-snug text-slate-500">{t.subtitle}</span>}
            </span>
            {t.locked ? <Lock className="h-4 w-4 shrink-0 text-slate-400" /> : <ChevronRight className="h-5 w-5 shrink-0 text-slate-400" />}
          </Link>
        ))}
        <Link href="/drug-classification" className={card}>
          <span className="min-w-0 flex-1">
            <span className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#b8935a]">Pharmacology</span>
            <span className="block font-serif text-lg font-semibold leading-snug text-[#1f3a5f]">Drug Classification</span>
            <span className="mt-0.5 block text-sm leading-snug text-slate-500">Every drug class as a chart, with doses and brand names.</span>
          </span>
          <Pill className="h-5 w-5 shrink-0 text-slate-400" />
        </Link>
      </div>
    </div>
  )
}
