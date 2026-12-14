"use client"
// One ready-made Long Answers chapter: just the questions and their answers, edge to edge, re-flowing to any screen width.
// The page sits in an isolated frame (its own styles never touch the app, no scripts run). The chapter's logo, title and outer boxes are
// hidden, the section bars become slim headings (Long Essays, Short Essays, Short Answers), sections with no questions are removed, and the app's reading style is added on top.
// Taps are passed into the frame from here, so the page cannot be selected or copied.
import Link from "next/link"
import { useParams } from "next/navigation"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { ChevronLeft, Loader2 } from "lucide-react"
import { useUser } from "@/firebase"
import { ZoomReader } from "@/components/notes/zoom-reader"

// App reading style, added to the end of the chapter's own styles so it wins.
const READER_CSS = `
/* notes style */
html{-webkit-text-size-adjust:100%;background:#fff!important}
body{margin:0!important;padding:6px 10px 28px!important;max-width:none!important;width:auto!important;min-width:0!important;background:#fff!important;color:#1a237e!important;font-size:17px;line-height:1.55}
body,body *{font-family:'Patrick Hand','Segoe Print','Comic Sans MS',cursive!important;letter-spacing:.01em}
*,*::before,*::after{box-sizing:border-box}
img,svg,video,canvas{max-width:100%!important;height:auto}
p,li,td,th,summary,span,div{overflow-wrap:break-word}
b,strong{font-weight:400!important;color:#111!important;text-shadow:0 0 0 #111,.35px 0 0 #111}
p{margin:.45rem 0}
ul,ol{padding-left:1.15rem!important;margin:.4rem 0 .8rem!important}
li{margin:.4rem 0!important;line-height:1.55}
li::marker{color:#7986cb}
h3,h4{display:block!important;width:auto!important;background:none!important;border:0!important;padding:0!important;margin:14px 0 4px!important;color:#1a237e!important;font-style:italic;font-weight:400!important;font-size:1.12em!important;line-height:1.3;text-decoration:underline!important;text-decoration-color:#1a237e!important}
table{display:block;max-width:100%;overflow-x:auto;border-collapse:collapse;margin:12px 0!important;font-size:.95rem!important;line-height:1.4}
th,td{border:1.5px solid #1a237e!important;padding:6px 8px!important;vertical-align:top;color:#1a237e;word-break:normal;overflow-wrap:break-word}
th{background:#eceff1!important;color:#000!important;font-weight:400!important}
tr:nth-child(even) td{background:#fff!important}
.kv td:first-child{background:#fff!important;width:auto!important}
td:first-child,th:first-child{min-width:5.5em}
pre,code{white-space:pre-wrap;overflow-wrap:anywhere}
summary{cursor:pointer;list-style:none;line-height:1.35}
summary::-webkit-details-marker{display:none}
figure img,figure.wide img,figure.fl img{border:1.5px solid #1a237e!important;border-radius:0!important;padding:0!important;background:#fff}
figcaption{font-size:.85rem!important;color:#666!important;text-align:center;line-height:1.3}
figure.fl img{width:100%!important}
figure.fl{max-width:48%}
@media (max-width:520px){figure.fl{max-width:100%;float:none!important}}
.def,.mn,.mem,.clin,.xt,.tri{background:none!important;border:0!important;border-left:4px solid #999!important;border-radius:0!important;color:#1a237e!important;padding:4px 10px!important;margin:10px 0!important;font-size:1em!important}
.def b.t,.mn b.t,.mem b.t,.clin b.t,.xt b.t,.tri>b.t,b.t{color:#555!important;font-size:1.05em!important;text-decoration:none!important;text-shadow:none!important}
.bx{background:#fff!important;border:1.5px solid #1a237e!important;color:#1a237e!important;border-radius:6px!important}
.bx.root{color:#000!important;text-decoration:underline}
.arrow{color:#1a237e!important}
.qp-x{display:none!important}
.qp-keep{display:block!important;margin:0!important;padding:0!important;border:0!important;box-shadow:none!important;background:none!important;border-radius:0!important;width:100%!important;max-width:none!important;min-width:0!important;overflow:visible!important;float:none!important;position:static!important}
.qp-t{margin:6px 0 10px!important;padding:0 0 4px!important;border-bottom:2px solid #1a237e!important;text-align:center;font-family:'Caveat',cursive!important;font-weight:600!important;font-size:2rem!important;line-height:1.2!important;color:#000!important}
.qp-h{margin:26px 2px 8px!important;padding:0 0 2px!important;border-bottom:2px solid #1a237e!important;font-family:'Caveat',cursive!important;font-weight:600!important;font-size:1.65rem!important;line-height:1.2!important;color:#1a237e!important}
.qp-q{margin:0 0 4px!important;border:0!important;border-radius:0!important;box-shadow:none!important;background:none!important;overflow:visible!important}
summary.qh{display:flex!important;align-items:flex-start!important;gap:8px;background:none!important;border:0!important;border-left:4px solid #1a237e!important;border-radius:0!important;padding:6px 10px!important;margin:16px 0 6px!important}
details.q[open]>summary.qh{background:none!important;border-bottom:0!important}
details.q:not([open])>summary.qh:hover{background:#f3f5ff!important}
.qn{background:none!important;color:#000!important;padding:0!important;border-radius:0!important;font-size:1.12rem!important}
.qn::after{content:"."}
.qt{color:#000!important;font-size:1.15rem!important;line-height:1.35!important;font-weight:400!important}
.mk,.rp{background:none!important;border:0!important;border-bottom:1.5px solid #1a237e!important;border-radius:0!important;color:#1a237e!important;padding:0 2px!important;font-size:.85rem!important}
.rp{border-bottom-style:dashed!important;color:#666!important}
.qh .chev{border-color:#1a237e!important}
.qb{padding:2px 4px 8px!important;font-size:1.02rem!important;line-height:1.6!important;background:none!important}
`

const SECTION = /\b\d+\s+questions?\b/i
const EMPTY = /(^|[^\d.])0\s+questions?\b/i
const sumText = (det: Element) => (Array.from(det.children).find((c) => c.tagName === "SUMMARY")?.textContent || "").replace(/\s+/g, " ")

// Removes sections with no questions, hides everything except the questions (and the boxes that hold them), then adds the reader style.
function prepare(raw: string): { html: string; empty: boolean } {
  try {
    const d = new DOMParser().parseFromString(raw, "text/html")
    let removed = 0
    Array.from(d.querySelectorAll("details")).forEach((det) => {
      if (det.parentElement?.closest("details")) return
      if (EMPTY.test(sumText(det))) { det.remove(); removed++ }
    })
    const isSec = (det: Element) => SECTION.test(sumText(det))
    const qs = Array.from(d.querySelectorAll("details")).filter((det) => {
      const up = det.parentElement?.closest("details")
      return !isSec(det) && (!up || isSec(up))
    })
    if (qs.length) {
      const keep = new Set<Element>()
      qs.forEach((q) => {
        q.classList.add("qp-q")
        let p = q.parentElement
        while (p && p !== d.body) { keep.add(p); p = p.parentElement }
      })
      keep.forEach((p) => {
        p.classList.add("qp-keep")
        if (p.tagName === "DETAILS") p.setAttribute("open", "")
      })
      const hide = (parent: Element) => Array.from(parent.children).forEach((c) => { if (!keep.has(c) && !c.classList.contains("qp-q")) c.classList.add("qp-x") })
      hide(d.body)
      keep.forEach(hide)
      keep.forEach((p) => {
        if (p.tagName !== "DETAILS") return
        const t = sumText(p), m = t.match(/^(.*?\bmarks?)/i)
        const h = d.createElement("div")
        h.className = "qp-h"
        h.textContent = (m ? m[1] : t).trim()
        p.insertBefore(h, p.firstChild)
      })
      const ct = (d.querySelector(".title h1")?.textContent || "").replace(/\s+/g, " ").trim()
      if (ct) { const th = d.createElement("div"); th.className = "qp-t"; th.textContent = ct; d.body.insertBefore(th, d.body.firstChild) }
    }
    const link = d.createElement("link")
    link.rel = "stylesheet"
    link.href = "https://fonts.googleapis.com/css2?family=Patrick+Hand&family=Caveat:wght@600&display=swap"
    const meta = d.createElement("meta")
    meta.name = "viewport"
    meta.content = "width=device-width, initial-scale=1"
    const style = d.createElement("style")
    style.textContent = READER_CSS
    d.head.appendChild(meta); d.head.appendChild(link); d.head.appendChild(style)
    return { html: "<!doctype html>" + d.documentElement.outerHTML, empty: removed > 0 && qs.length === 0 }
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
  const box = useRef<HTMLDivElement>(null)
  const [pw, setPw] = useState(0) // page width = the width available on this screen; pinch zoom works on top of it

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

  // follow the width available on screen (rotation, window resize); small changes are ignored
  useEffect(() => {
    const el = box.current
    if (!el) return
    const f = () => { const w = Math.round(el.clientWidth); if (w > 0) setPw((p) => (Math.abs(p - w) > 24 ? w : p)) }
    f()
    if (typeof ResizeObserver === "undefined") return
    const ro = new ResizeObserver(f)
    ro.observe(el)
    return () => ro.disconnect()
  }, [page])

  // the page re-flows when the screen width changes, so measure again
  useEffect(() => {
    const el = wrap.current
    if (!el || typeof ResizeObserver === "undefined") return
    const ro = new ResizeObserver(() => { measure(); setTimeout(measure, 150) })
    ro.observe(el)
    return () => ro.disconnect()
  }, [measure, page, pw])

  // a tap on the page: find what is under the finger inside the frame and open / close that question
  const tap = (e: React.MouseEvent) => {
    const f = frame.current, d = f?.contentDocument
    if (!f || !d) return
    const r = f.getBoundingClientRect()
    if (!r.width) return
    const k = f.offsetWidth / r.width // the page may be zoomed, so map the tap back to the page
    const el = d.elementFromPoint((e.clientX - r.left) * k, (e.clientY - r.top) * k) as HTMLElement | null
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
    <div ref={box} className="mx-auto w-full max-w-[960px] bg-white pb-10">
      <Link href={back} className="inline-flex items-center gap-1 px-3 pb-1 pt-3 text-xs font-bold uppercase tracking-widest text-primary hover:underline"><ChevronLeft className="h-3 w-3" /> {info.subjectName || "Chapters"}</Link>
      {page.empty ? (
        <div className="py-16 text-center text-sm text-muted-foreground">No questions in this chapter yet.</div>
      ) : pw > 0 && (
        <ZoomReader key={pw} plain pageWidth={pw}>
        <div ref={wrap}>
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
        </ZoomReader>
      )}
    </div>
  )
}
