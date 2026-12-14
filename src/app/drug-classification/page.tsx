"use client"
import Link from "next/link"
import { ChevronRight } from "lucide-react"
import { DRUG_CHAPTERS } from "@/data/drug-classification"

export default function DrugClassificationPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <Link href="/visual-lab" className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#b8935a]">Visual Lab</Link>
      <h1 className="mt-1 font-serif text-3xl font-semibold tracking-tight text-[#1f3a5f]">Drug Classification</h1>
      <p className="mt-1 text-sm text-slate-500">Every drug class as a chart, with doses and brand names. Open a chapter, then switch between the chart and a simple list.</p>
      <div className="mt-6 space-y-3">
        {DRUG_CHAPTERS.map((c) => (
          <Link key={c.id} href={`/drug-classification/${c.id}`} className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-white px-4 py-4 shadow-[0_1px_2px_rgba(16,24,40,.04),0_6px_18px_rgba(16,24,40,.04)] transition hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-[0_10px_26px_rgba(31,58,95,.12)]">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#f1f4f8] font-serif text-lg font-semibold text-[#1f3a5f]">{c.number}</span>
            <span className="min-w-0 flex-1">
              <span className="block font-serif text-lg font-semibold leading-snug text-[#1f3a5f]">{c.title}</span>
              <span className="mt-0.5 block text-xs leading-relaxed text-slate-500">{c.charts.map((x) => x.title).join(", ")}</span>
            </span>
            <ChevronRight className="h-5 w-5 shrink-0 text-slate-400" />
          </Link>
        ))}
      </div>
    </div>
  )
}
