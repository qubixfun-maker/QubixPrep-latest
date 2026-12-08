"use client"
// One ready-made Long Answers chapter, shown at the real screen width so the text reflows and stays easy to read on any screen.
// The page sits in an isolated frame (its own styles never touch the app, no scripts run); the app's reading style is added on top.
// Sections with no questions are removed. Taps are passed into the frame from here, so the page cannot be selected or copied.
import Link from "next/link"
import { useParams } from "next/navigation"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { ChevronLeft, Loader2 } from "lucide-react"
import { useUser } from "@/firebase"

// App reading style, added to the end of the chapter's own styles so it wins.
const READER_CSS = `
html{-webkit-text-size-adjust:100%}
body{margin:0!important;padding:14px 12px 28px!important;max-width:none!important;width:auto!important;min-width:0!important;background:#fff!important;color:#1b2338;font-size:16px;line-height:1.65}
body,body *{font-family:Inter,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif!important}
*,*::before,*::after{box-sizing:border-box}
img,svg,video,canvas{max-width:100%!important;height:auto}
h1,h2,h3,h4{line-height:1.25;overflow-wrap:anywhere}
h1{font-size:clamp(1.35rem,5.2vw,1.9rem)!important}
p,li,td,th,summary,span,div{overflow-wrap:anywhere}
table{display:block;max-width:100%;overflow-x:auto;border-collapse:collapse}
td,th{padding:8px 10px;vertical-align:top}
pre,code{white-space:pre-wrap;overflow-wrap:anywhere}
details{margin:12px 0!important;border-radius:16px!important;overflow:hidden}
summary{cursor:pointer;list-style:none;line-height:1.35}
summary::-webkit-details-marker{display:none}
figure.fl img{max-width:100%!important;width:100%!important}
figure.fl{max-width:48%}
@media (max-width:520px){figure.fl{max-width:100%;float:none!important}}
`

// Drops every top-level section that holds no questions (for example "Long Essays · 10 marks · 0 questions"), then adds the reader style.
function prepare(raw: string): { html: string; empty: boolean } {
  try {
    const d = new DOMParser().parseFromString(raw, "text/html")
    let kept = 0, removed = 0
    Array.from(d.querySelectorAll("details")).forEach((det) => {
      if (det.parentElement?.closest("details")) return
      const head = (det.querySelector("summary")?.textContent || "").replace(/\s+/g, " ")
      if (/(^|[^\d.])0\s+questions?\b/i.test(head)) { det.remove(); removed++ } else kept++
    })
    const link = d.createElement("link")
    link.rel = "stylesheet"
    link.href = "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap"
    const meta = d.createElement("meta")
    meta.name = "viewport"
    meta.content = "width=device-width, initial-scale=1"
    const style = d.createElement("style")
    style.textContent = READER_CSS
    d.head.appendChild(meta); d.head.appendChild(link); d.head.appendChild(style)
    return { html: "<!doctype html>" + d.documentElement.outerHTML, empty: removed > 0 && kept === 0 }
  } catch {
    return { html: raw.replace("</head>", `<style>${READER_CSS}</style></head>`), empty: false }
  }
}

export default function LongAnswerSheetViewer() {
  const { id } = useParams<{ id: string }>()
  const { user } = useUser()
  const [raw, setRaw] = useState("")
  const [info, setInfo] = useState<{ title: string; subjectId: string; subjectName: string; email: string | null } | null>(null)
  const [err, setErr] = useState("")
  const [h, setH] = useState(800)
  const frame = useRef<HTMLIFrameElement>(null)
  const wrap = useRef<HTMLDivElement>(null)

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
        if (on) { setInfo({ title: out.title, subjectId: out.subjectId, subjectName: out.subjectName, email: out.email || null }); setRaw(text) }
      } catch (e: any) { if (on) setErr(e?.message || "Could not open this chapter.") }
    })()
    return () => { on = false }
  }, [user, id])

  const page = useMemo(() => (raw ? prepare(raw) : null), [raw])

  const measure = useCallback(() => {
    const d = frame.current?.contentDocument
    if (d?.documentElement) setH(Math.max(300, Math.ceil(d.documentElement.scrollHeight)))
  }, [])

  // the page re-flows when the screen width changes, so measure again
  useEffect(() => {
    const el = wrap.current
    if (!el || typeof ResizeObserver === "undefined") return
    const ro = new ResizeObserver(() => { measure(); setTimeout(measure, 150) })
    ro.observe(el)
    return () => ro.disconnect()
  }, [measure, page])

  // a tap on the page: find what is under the finger inside the frame and open / close that question
  const tap = (e: React.MouseEvent) => {
    const f = frame.current, d = f?.contentDocument
    if (!f || !d) return
    const r = f.getBoundingClientRect()
    const el = d.elementFromPoint(e.clientX - r.left, e.clientY - r.top) as HTMLElement | null
    const det = el?.closest("summary")?.parentElement as HTMLDetailsElement | null
    if (det && det.tagName === "DETAILS") { det.open = !det.open; setTimeout(measure, 0); setTimeout(measure, 300) }
  }

  const back = info?.subjectId ? `/long-answers/${info.subjectId}` : "/long-answers"
  if (err) return (
    <div className="mx-auto max-w-md p-10 text-center">
      <p className="text-sm text-muted-foreground">{err}</p>
      <Link href={back} className="mt-4 inline-block text-sm font-bold text-primary">Back to chapters</Link>
    </div>
  )
  if (!page || !info) return <div className="flex h-[60vh] items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>

  const wm = info.email ? `url("data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='420' height='240'><text x='20' y='140' transform='rotate(-24 210 120)' font-family='sans-serif' font-size='17' fill='rgba(12,27,50,0.07)'>${info.email.replace(/[<>&'"]/g, "")}</text></svg>`)}")` : undefined

  return (
    <div className="mx-auto w-full max-w-3xl px-3 pb-10 pt-4 md:px-6">
      <Link href={back} className="mb-3 inline-flex items-center gap-1 text-xs font-bold uppercase tracking-widest text-primary hover:underline"><ChevronLeft className="h-3 w-3" /> {info.subjectName || "Chapters"}</Link>
      {page.empty ? (
        <div className="rounded-2xl border bg-card py-16 text-center text-sm text-muted-foreground">No questions in this chapter yet.</div>
      ) : (
        <div ref={wrap} className="overflow-hidden rounded-2xl border bg-white shadow-sm">
          <div style={{ position: "relative" }}>
            <iframe
              ref={frame}
              title={info.title}
              srcDoc={page.html}
              sandbox="allow-same-origin"
              scrolling="no"
              onLoad={() => {
                measure(); setTimeout(measure, 400); setTimeout(measure, 1500)
                const d = frame.current?.contentDocument
                d?.fonts?.ready.then(measure).catch(() => {})
                d?.addEventListener("toggle", measure, true)
                d?.querySelectorAll("img").forEach((im) => im.addEventListener("load", measure))
              }}
              style={{ width: "100%", height: h, border: 0, display: "block", pointerEvents: "none" }}
            />
            <div aria-hidden onClick={tap} style={{ position: "absolute", inset: 0, cursor: "pointer", backgroundImage: wm }} />
          </div>
        </div>
      )}
    </div>
  )
}
