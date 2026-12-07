// Adds the "uploaded chapter pages" option to the Long Answers subject page and a link on the admin page.
// Safe to run twice. Run from the repo root:  node apply-la-docs.mjs
import fs from 'fs'
const edit = (file, pairs) => {
  let s = fs.readFileSync(file, 'utf8')
  for (const [a, b, mark] of pairs) {
    if (s.includes(mark)) { console.log('already done:', file, '-', mark.slice(0, 40)); continue }
    if (s.split(a).length !== 2) throw new Error('Could not find the exact spot in ' + file + ': ' + a.slice(0, 60))
    s = s.replace(a, () => b)
    console.log('edited:', file)
  }
  fs.writeFileSync(file, s)
}

edit('src/app/admin/page.tsx', [[
  '          <Link href="/admin/top100-docs">',
  `          <Link href="/admin/long-answer-docs">
            <Button variant="outline" className="rounded-xl gap-2 glass border-teal-500/30 text-teal-500 hover:bg-teal-500/10">
              <BookOpenText className="h-4 w-4" /> Long Answers pages
            </Button>
          </Link>
          <Link href="/admin/top100-docs">`,
  '/admin/long-answer-docs']])

const SUB = 'src/app/long-answers/[subjectId]/page.tsx'
edit(SUB, [
  ['import { useMemo, use } from "react"\nimport { useDoc, useCollection, useFirestore } from "@/firebase"',
   'import { useMemo, use, useEffect, useState } from "react"\nimport { useDoc, useCollection, useFirestore, useUser } from "@/firebase"', 'useUser } from "@/firebase"'],
  ['  const { isLocked, canAccessContent } = useLongAnswerAccess(subjectId)\n',
   '  const { isLocked, canAccessContent } = useLongAnswerAccess(subjectId)\n' + "  // chapters uploaded as ready-made pages; a subject without any keeps the original Long Answers below\n  const { user } = useUser()\n  const [uploaded, setUploaded] = useState<any[] | null | undefined>(undefined) // undefined = still checking, null = none\n  useEffect(() => {\n    if (!user) return\n    let on = true\n    ;(async () => {\n      try {\n        const idToken = await user.getIdToken()\n        const res = await fetch(\"/api/long-answers/docs/list\", { method: \"POST\", headers: { \"Content-Type\": \"application/json\" }, body: JSON.stringify({ idToken, subjectId }) })\n        const out = await res.json().catch(() => ({}))\n        if (on) setUploaded(res.ok && Array.isArray(out.docs) && out.docs.length ? out.docs : null)\n      } catch { if (on) setUploaded(null) }\n    })()\n    return () => { on = false }\n  }, [user, subjectId])" + '\n', 'docs/list'],
  ['  if (checkingAuth || subjectLoading) return <div className="h-screen flex items-center justify-center"><Loader2 className="h-8 w-8 text-primary animate-spin" /></div>\n',
   "  if (checkingAuth || subjectLoading || uploaded === undefined) return <div className=\"h-screen flex items-center justify-center\"><Loader2 className=\"h-8 w-8 text-primary animate-spin\" /></div>\n\n  if (uploaded) {\n    const q = search.trim().toLowerCase()\n    const shown = uploaded.filter((d: any) => !q || String(d.title).toLowerCase().includes(q) || String(d.part).toLowerCase().includes(q))\n    const groups: { part: string; info: string; items: any[] }[] = []\n    shown.forEach((d: any) => {\n      let g = groups.find((x) => x.part === d.part)\n      if (!g) { g = { part: d.part, info: d.partInfo, items: [] }; groups.push(g) }\n      g.items.push(d)\n    })\n    return (\n      <div className=\"max-w-4xl mx-auto p-4 md:p-12 space-y-8 animate-in slide-in-from-right-4 duration-700\">\n        <div>\n          <Link href=\"/long-answers\" className={`text-xs font-bold uppercase tracking-widest ${color.text} flex items-center gap-1 mb-4 hover:underline w-fit`}>\n            <ChevronLeft className=\"h-3 w-3\" /> Back to Subjects\n          </Link>\n          <h1 className=\"text-3xl md:text-4xl font-bold tracking-tight\">{subject ? (subject as any).name : 'Subject'}</h1>\n          <p className=\"text-muted-foreground mt-2\">Pick a chapter, then tap a question to see its model answer.</p>\n          {uploaded.some((d: any) => d.locked) && <p className=\"mt-2 text-sm font-semibold text-accent\">The first chapter is free. <Link href=\"/pricing\" className=\"underline\">Unlock all chapters</Link></p>}\n        </div>\n        {groups.map((g) => (\n          <section key={g.part || \"all\"} className=\"space-y-3\">\n            {g.part && (\n              <div>\n                <h2 className=\"text-lg font-bold\">{g.part}</h2>\n                {g.info && <p className=\"text-xs text-muted-foreground\">{g.info}</p>}\n              </div>\n            )}\n            <div className=\"grid md:grid-cols-2 gap-3\">\n              {g.items.map((d: any) => (\n                <Link key={d.id} href={d.locked ? \"/pricing\" : `/long-answers/sheet/${d.id}`}>\n                  <div className={`p-5 rounded-2xl glass border ${color.border} hover:bg-white/5 transition-all duration-300 group flex items-center justify-between gap-4`}>\n                    <div className=\"flex items-center gap-4 min-w-0\">\n                      <div className={`p-3 rounded-xl ${color.bgSolid} ${color.text} shrink-0`}><BookOpen className=\"h-5 w-5\" /></div>\n                      <div className=\"min-w-0\">\n                        <p className=\"min-w-0 break-words font-bold\">{d.chapter ? `${d.chapter}. ` : \"\"}{d.title}</p>\n                        <p className=\"text-xs text-muted-foreground mt-1\">{d.qCount} question{d.qCount !== 1 ? 's' : ''}</p>\n                      </div>\n                    </div>\n                    {d.locked ? <Lock className=\"h-4 w-4 shrink-0 text-muted-foreground\" /> : <ChevronRight className={`h-4 w-4 ${color.text} group-hover:translate-x-1 transition-transform shrink-0`} />}\n                  </div>\n                </Link>\n              ))}\n            </div>\n          </section>\n        ))}\n        {groups.length === 0 && <div className=\"text-center py-12 text-muted-foreground\">No chapters match your search.</div>}\n      </div>\n    )\n  }\n", 'uploaded === undefined'],
])
