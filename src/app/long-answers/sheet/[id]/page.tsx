"use client"
// One ready-made Long Answers chapter: a self-contained page shown like a PDF you can pinch-zoom (no buttons).
// Tap a question to open its answer. The page sits in an isolated frame (its own styles never touch the app, no scripts run);
// taps are passed into the frame from here so zooming and scrolling keep working.
import Link from "next/link"
import { useParams } from "next/navigation"
import { useCallback, useEffect, useRef, useState } from "react"
import { ChevronLeft, Loader2 } from "lucide-react"
import { useUser } from "@/firebase"
import { ZoomReader } from "@/components/notes/zoom-reader"

const PW = 460 // page width: narrow enough that the chapter's own phone layout is used, then scaled to the screen

export default function LongAnswerSheetViewer() {
  const { id } = useParams<{ id: string }>()
  const { user } = useUser()
  const [html, setHtml] = useState("")
  const [info, setInfo] = useState<{ title: string; subjectId: string; subjectName: string; email: string | null } | null>(null)
  const [err, setErr] = useState("")
  const [h, setH] = useState(1200)
  const frame = useRef<HTMLIFrameElement>(null)

  useEffect(() => {
    if (!user || !id) return
    let on = true
    ;(async () => {
      try {
        const idToken = await user.getIdToken()
        const res = await fetch("/api/long-answers/docs/open", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ idToken, id }) })
        const out = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(out.error || "Could not open this chapter.")
        const file = await fetch(out.url)
        if (!file.ok) throw new Error("Could not load this chapter. Please try again.")
        const text = await file.text()
        if (on) { setInfo({ title: out.title, subjectId: out.subjectId, subjectName: out.subjectName, email: out.email || null }); setHtml(text) }
      } catch (e: any) { if (on) setErr(e?.message || "Could not open this chapter.") }
    })()
    return () => { on = false }
  }, [user, id])

  const measure = useCallback(() => {
    const d = frame.current?.contentDocument
    if (d?.body) setH(Math.max(400, Math.ceil(d.body.getBoundingClientRect().height)))
  }, [])

  // a tap on the page: find what is under the finger inside the frame and open / close that question
  const tap = (e: React.MouseEvent) => {
    const f = frame.current, d = f?.contentDocument
    if (!f || !d) return
    const r = f.getBoundingClientRect()
    if (!r.width) return
    const k = PW / r.width
    const el = d.elementFromPoint((e.clientX - r.left) * k, (e.clientY - r.top) * k) as HTMLElement | null
    const sum = el?.closest("summary")
    const det = sum?.parentElement as HTMLDetailsElement | null
    if (det && det.tagName === "DETAILS") { det.open = !det.open; setTimeout(measure, 0); setTimeout(measure, 300) }
  }

  const back = info?.subjectId ? `/long-answers/${info.subjectId}` : "/long-answers"
  if (err) return (
    <div className="mx-auto max-w-md p-10 text-center">
      <p className="text-sm text-muted-foreground">{err}</p>
      <Link href={back} className="mt-4 inline-block text-sm font-bold text-primary">Back to chapters</Link>
    </div>
  )
  if (!html || !info) return <div className="flex h-[60vh] items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>

  const wm = info.email ? `url("data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='420' height='240'><text x='20' y='140' transform='rotate(-24 210 120)' font-family='sans-serif' font-size='17' fill='rgba(12,27,50,0.07)'>${info.email.replace(/[<>&'"]/g, "")}</text></svg>`)}")` : undefined

  return (
    <div>
      <div className="flex items-center gap-2 bg-slate-200 px-3 pt-2">
        <Link href={back} className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-widest text-slate-600 hover:underline"><ChevronLeft className="h-3 w-3" /> {info.subjectName || "Chapters"}</Link>
      </div>
      <ZoomReader pageWidth={PW}>
        <div style={{ position: "relative" }}>
          <iframe
            ref={frame}
            title={info.title}
            srcDoc={html.replace("</head>", "<style>figure.fl img{max-width:100%!important;width:100%!important}figure.fl{max-width:48%}</style></head>")}
            sandbox="allow-same-origin"
            scrolling="no"
            onLoad={() => {
              measure(); setTimeout(measure, 400); setTimeout(measure, 1500)
              const d = frame.current?.contentDocument
              d?.fonts?.ready.then(measure).catch(() => {})
              d?.addEventListener("toggle", measure, true)
              d?.querySelectorAll("img").forEach((im) => im.addEventListener("load", measure))
            }}
            style={{ width: PW, height: h, border: 0, display: "block", pointerEvents: "none" }}
          />
          <div aria-hidden onClick={tap} style={{ position: "absolute", inset: 0, cursor: "pointer", backgroundImage: wm }} />
        </div>
      </ZoomReader>
    </div>
  )
}
