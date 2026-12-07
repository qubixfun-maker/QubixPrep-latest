"use client"
import { useTopSearch } from "@/components/layout/top-search"

import { useMemo, use, useEffect, useState } from "react"
import { useDoc, useCollection, useFirestore, useUser } from "@/firebase"
import { doc, collection, query, orderBy } from "firebase/firestore"
import { ChevronRight, ChevronLeft, Loader2, BookOpen, Lock } from "lucide-react"
import Link from "next/link"
import { useRequireAuth } from "@/hooks/use-require-auth"
import { getSubjectColor } from "@/lib/subject-colors"
import { useLongAnswerAccess } from "@/hooks/use-long-answer-access"

export default function LongAnswersChaptersPage({ params }: { params: Promise<{ subjectId: string }> }) {
  const { subjectId } = use(params)
  const db = useFirestore()

  const subjectRef = useMemo(() => (!db ? null : doc(db, 'subjects', subjectId)), [db, subjectId])
  const { data: subject, loading: subjectLoading } = useDoc(subjectRef)

  const chaptersQuery = useMemo(() => (!db ? null : query(collection(db, 'subjects', subjectId, 'essayChapters'), orderBy('title', 'asc'))), [db, subjectId])
  const { data: chapters, loading: chaptersLoading } = useCollection(chaptersQuery)

  const { checkingAuth } = useRequireAuth()
  const { isLocked, canAccessContent } = useLongAnswerAccess(subjectId)
  // chapters uploaded as ready-made pages; a subject without any keeps the original Long Answers below
  const { user } = useUser()
  const [uploaded, setUploaded] = useState<any[] | null | undefined>(undefined) // undefined = still checking, null = none
  useEffect(() => {
    if (!user) return
    let on = true
    ;(async () => {
      try {
        const idToken = await user.getIdToken()
        const res = await fetch("/api/long-answers/docs/list", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ idToken, subjectId }) })
        const out = await res.json().catch(() => ({}))
        if (on) setUploaded(res.ok && Array.isArray(out.docs) && out.docs.length ? out.docs : null)
      } catch { if (on) setUploaded(null) }
    })()
    return () => { on = false }
  }, [user, subjectId])
  const [search] = useTopSearch("Search chapters…")
  const color = getSubjectColor(subject ? (subject as any).name : subjectId)

  if (checkingAuth || subjectLoading || uploaded === undefined) return <div className="h-screen flex items-center justify-center"><Loader2 className="h-8 w-8 text-primary animate-spin" /></div>

  if (uploaded) {
    const q = search.trim().toLowerCase()
    const shown = uploaded.filter((d: any) => !q || String(d.title).toLowerCase().includes(q) || String(d.part).toLowerCase().includes(q))
    const groups: { part: string; info: string; items: any[] }[] = []
    shown.forEach((d: any) => {
      let g = groups.find((x) => x.part === d.part)
      if (!g) { g = { part: d.part, info: d.partInfo, items: [] }; groups.push(g) }
      g.items.push(d)
    })
    return (
      <div className="max-w-4xl mx-auto p-4 md:p-12 space-y-8 animate-in slide-in-from-right-4 duration-700">
        <div>
          <Link href="/long-answers" className={`text-xs font-bold uppercase tracking-widest ${color.text} flex items-center gap-1 mb-4 hover:underline w-fit`}>
            <ChevronLeft className="h-3 w-3" /> Back to Subjects
          </Link>
          <h1 className="text-3xl md:text-4xl font-bold tracking-tight">{subject ? (subject as any).name : 'Subject'}</h1>
          <p className="text-muted-foreground mt-2">Pick a chapter, then tap a question to see its model answer.</p>
          {uploaded.some((d: any) => d.locked) && <p className="mt-2 text-sm font-semibold text-accent">The first chapter is free. <Link href="/pricing" className="underline">Unlock all chapters</Link></p>}
        </div>
        {groups.map((g) => (
          <section key={g.part || "all"} className="space-y-3">
            {g.part && (
              <div>
                <h2 className="text-lg font-bold">{g.part}</h2>
                {g.info && <p className="text-xs text-muted-foreground">{g.info}</p>}
              </div>
            )}
            <div className="grid md:grid-cols-2 gap-3">
              {g.items.map((d: any) => (
                <Link key={d.id} href={d.locked ? "/pricing" : `/long-answers/sheet/${d.id}`}>
                  <div className={`p-5 rounded-2xl glass border ${color.border} hover:bg-white/5 transition-all duration-300 group flex items-center justify-between gap-4`}>
                    <div className="flex items-center gap-4 min-w-0">
                      <div className={`p-3 rounded-xl ${color.bgSolid} ${color.text} shrink-0`}><BookOpen className="h-5 w-5" /></div>
                      <div className="min-w-0">
                        <p className="min-w-0 break-words font-bold">{d.chapter ? `${d.chapter}. ` : ""}{d.title}</p>
                        <p className="text-xs text-muted-foreground mt-1">{d.qCount} question{d.qCount !== 1 ? 's' : ''}</p>
                      </div>
                    </div>
                    {d.locked ? <Lock className="h-4 w-4 shrink-0 text-muted-foreground" /> : <ChevronRight className={`h-4 w-4 ${color.text} group-hover:translate-x-1 transition-transform shrink-0`} />}
                  </div>
                </Link>
              ))}
            </div>
          </section>
        ))}
        {groups.length === 0 && <div className="text-center py-12 text-muted-foreground">No chapters match your search.</div>}
      </div>
    )
  }

  return (
    <div className="max-w-4xl mx-auto p-4 md:p-12 space-y-8 animate-in slide-in-from-right-4 duration-700">
      <div>
        <Link href="/long-answers" className={`text-xs font-bold uppercase tracking-widest ${color.text} flex items-center gap-1 mb-4 hover:underline w-fit`}>
          <ChevronLeft className="h-3 w-3" /> Back to Subjects
        </Link>
        <h1 className="text-3xl md:text-4xl font-bold tracking-tight">{subject ? (subject as any).name : 'Subject'}</h1>
        <p className="text-muted-foreground mt-2">Pick a chapter to see its Long Essays, Short Essays &amp; Short Answers.</p>
        {!canAccessContent && <p className="mt-2 text-sm font-semibold text-accent">The first chapter is free. <Link href="/pricing" className="underline">Unlock all chapters</Link></p>}
      </div>

      {chaptersLoading ? (
        <div className="flex justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
      ) : chapters && chapters.length > 0 ? (
        <div className="grid md:grid-cols-2 gap-4">
          {chapters.filter((c: any) => !search.trim() || String(c.title).toLowerCase().includes(search.trim().toLowerCase())).map((ch: any) => {
            const counts = ch.sectionCounts || {}
            const total = (counts['long-essays'] || 0) + (counts['short-essays'] || 0) + (counts['short-answers'] || 0)
            const locked = isLocked(ch.id)
            return (
              <Link key={ch.id} href={`/long-answers/${subjectId}/${ch.id}`}>
                <div className={`p-6 rounded-2xl glass border ${color.border} hover:bg-white/5 transition-all duration-300 group flex items-center justify-between gap-4`}>
                  <div className="flex items-center gap-4 min-w-0">
                    <div className={`p-3 rounded-xl ${color.bgSolid} ${color.text} shrink-0`}>
                      <BookOpen className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="min-w-0 break-words font-bold">{ch.title}</p>
                      <p className="text-xs text-muted-foreground mt-1">{total} question{total !== 1 ? 's' : ''}</p>
                    </div>
                  </div>
                  {locked ? <Lock className="h-4 w-4 shrink-0 text-muted-foreground" /> : <ChevronRight className={`h-4 w-4 ${color.text} group-hover:translate-x-1 transition-transform shrink-0`} />}
                </div>
              </Link>
            )
          })}
        </div>
      ) : (
        <div className="text-center py-16 text-muted-foreground rounded-2xl glass border-none">
          No chapters uploaded for this subject yet.
        </div>
      )}
    </div>
  )
}
