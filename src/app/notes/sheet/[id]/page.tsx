"use client"
// One ready-made Rapid Revision Notes chapter, shown at the real screen width (the notes re-flow to the screen) with pinch-to-zoom.
// The page sits in an isolated frame (its own styles never touch the app, no scripts run). The page cannot be selected or copied.
import Link from "next/link"
import { useParams } from "next/navigation"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { ChevronLeft, Loader2 } from "lucide-react"
import { useUser } from "@/firebase"
import { ZoomReader } from "@/components/notes/zoom-reader"

const EXTRA_CSS = `html{-webkit-text-size-adjust:100%;background:#fff!important}body{overflow-x:hidden}img,svg,video,canvas{max-width:100%;height:auto}`

function prepare(raw: string): string {
  const tag = `<meta name="viewport" content="width=device-width, initial-scale=1"><style>${EXTRA_CSS}</style>`
  return /<\/head>/i.test(raw) ? raw.replace(/<\/head>/i, tag + "</head>") : tag + raw
}

export default function NotesSheetViewer() {
  const { id } = useParams<{ id: string }>()
  const { user } = useUser()
  const [raw, setRaw] = useState("")
  const [info, setInfo] = useState<{ title: string; subjectId: string; subjectName: string; email: string | null } | null>(null)
  const [err, setErr] = useState("")
  const [h, setH] = useState(800)
  const [pw, setPw] = useState(0) // page width = the width available on this screen; pinch zoom works on top of it
  const frame = useRef<HTMLIFrameElement>(null)
  const wrap = useRef<HTMLDivElement>(null)
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!user || !id) return
    let on = true
    ;(async () => {
      try {
        const idToken = await user.getIdToken()
        const res = await fetch("/api/notes/docs/open", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ idToken, id }) })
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

  const html = useMemo(() => (raw ? prepare(raw) : ""), [raw])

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
  }, [html])

  // the page re-flows when the screen width changes, so measure again
  useEffect(() => {
    const el = wrap.current
    if (!el || typeof ResizeObserver === "undefined") return
    const ro = new ResizeObserver(() => { measure(); setTimeout(measure, 150) })
    ro.observe(el)
    return () => ro.disconnect()
  }, [measure, html, pw])

  const back = info?.subjectId ? `/notes/${info.subjectId}` : "/notes"
  if (err) return (
    <div className="mx-auto max-w-md p-10 text-center">
      <p className="text-sm text-muted-foreground">{err}</p>
      <Link href={back} className="mt-4 inline-block text-sm font-bold text-primary">Back to chapters</Link>
    </div>
  )
  if (!html || !info) return <div className="flex h-[60vh] items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>

  const wm = info.email ? `url("data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='420' height='240'><text x='20' y='140' transform='rotate(-24 210 120)' font-family='sans-serif' font-size='17' fill='rgba(12,27,50,0.07)'>${info.email.replace(/[<>&'"]/g, "")}</text></svg>`)}")` : undefined

  return (
    <div ref={box} className="mx-auto w-full max-w-[960px] bg-white pb-10">
      <Link href={back} className="inline-flex items-center gap-1 px-3 pb-1 pt-3 text-xs font-bold uppercase tracking-widest text-primary hover:underline"><ChevronLeft className="h-3 w-3" /> {info.subjectName || "Chapters"}</Link>
      {pw > 0 && (
        <ZoomReader key={pw} plain pageWidth={pw}>
          <div ref={wrap}>
            <div style={{ position: "relative" }}>
              <iframe
                ref={frame}
                title={info.title}
                srcDoc={html}
                sandbox="allow-same-origin"
                scrolling="no"
                onLoad={() => {
                  measure(); setTimeout(measure, 400); setTimeout(measure, 1500)
                  const d = frame.current?.contentDocument
                  d?.fonts?.ready.then(measure).catch(() => {})
                  d?.querySelectorAll("img").forEach((im) => im.addEventListener("load", measure))
                }}
                style={{ width: "100%", height: h, border: 0, display: "block", pointerEvents: "none" }}
              />
              <div aria-hidden style={{ position: "absolute", inset: 0, backgroundImage: wm }} />
            </div>
          </div>
        </ZoomReader>
      )}
    </div>
  )
}
