"use client"
// One Top 100 sheet, shown in the same handwriting style as the Rapid Revision Notes, re-flowing to the screen width, with pinch-to-zoom (no buttons).
// The file is shown inside an isolated frame, so its own styles never touch the app and it cannot run scripts. The page cannot be selected or copied.
import Link from "next/link"
import { useParams } from "next/navigation"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { Loader2 } from "lucide-react"
import { useUser } from "@/firebase"
import { ZoomReader } from "@/components/notes/zoom-reader"

// notes style, added after the sheet's own styles so it wins
const READER_CSS = `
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
.qn{background:none!important;color:#000!important;padding:0!important;border-radius:0!important;font-size:1.12rem!important}
.qn::after{content:"."}
.qt{color:#000!important;font-size:1.15rem!important;line-height:1.35!important;font-weight:400!important}
.mk,.rp{background:none!important;border:0!important;border-bottom:1.5px solid #1a237e!important;border-radius:0!important;color:#1a237e!important;padding:0 2px!important;font-size:.85rem!important}
.rp{border-bottom-style:dashed!important;color:#666!important}
.qb{padding:2px 4px 8px!important;font-size:1.02rem!important;line-height:1.6!important;background:none!important}
.cover,.appbar,.top,.back,.up,.nv{display:none!important}
.wrap,.page,.sheet,main{max-width:none!important;width:auto!important;margin:0!important;padding:0!important;box-shadow:none!important;background:none!important}
body.screen{background:#fff!important}
.title{display:block!important;border:0!important;margin:6px 0 10px!important;padding:0 0 4px!important;border-bottom:2px solid #1a237e!important;text-align:center}
.title h1,h1{font-family:'Caveat',cursive!important;font-weight:600!important;font-size:2rem!important;line-height:1.2!important;color:#000!important;background:none!important;margin:6px 0!important;text-decoration:none!important;border:0!important;padding:0!important}
.title span{display:block;font-size:1rem!important;color:#555!important}
.sec,h2{display:block!important;margin:26px 2px 8px!important;padding:0 0 2px!important;border:0!important;border-bottom:2px solid #1a237e!important;border-radius:0!important;background:none!important;font-family:'Caveat',cursive!important;font-weight:600!important;font-size:1.65rem!important;line-height:1.2!important;color:#1a237e!important}
.sec em{display:none}
.q{margin:0 0 4px!important;border:0!important;border-radius:0!important;box-shadow:none!important;background:none!important;overflow:visible!important}
.qh{display:flex!important;align-items:flex-start!important;gap:8px;background:none!important;border:0!important;border-left:4px solid #1a237e!important;border-radius:0!important;padding:6px 10px!important;margin:16px 0 6px!important}
.qn{background:none!important;color:#000!important;padding:0!important;border-radius:0!important;font-size:1.12rem!important}
.qn::after{content:"."}
.qt{color:#000!important;font-size:1.15rem!important;line-height:1.35!important;font-weight:400!important}
.mk,.rp{background:none!important;border:0!important;border-bottom:1.5px solid #1a237e!important;border-radius:0!important;color:#1a237e!important;padding:0 2px!important;font-size:.85rem!important}
.rp{border-bottom-style:dashed!important;color:#666!important}
.qb{padding:2px 4px 8px!important;font-size:1.02rem!important;line-height:1.6!important;background:none!important}
`

function prepare(raw: string): string {
  const tag = `<meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Patrick+Hand&family=Caveat:wght@600&display=swap"><style>${READER_CSS}</style>`
  return /<\/body>/i.test(raw) ? raw.replace(/<\/body>/i, () => tag + "</body>") : raw + tag
}

export default function Top100Viewer() {
  const { id } = useParams<{ id: string }>()
  const { user } = useUser()
  const [html, setHtml] = useState("")
  const [mark, setMark] = useState<string | null>(null)
  const [err, setErr] = useState("")
  const [h, setH] = useState(1200)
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
        const res = await fetch("/api/top100/doc", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ idToken, id }) })
        const out = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(out.error || "Could not open this topic.")
        const file = await fetch(out.url)
        if (!file.ok) throw new Error("Could not load this topic. Please try again.")
        const text = await file.text()
        if (on) { setMark(out.email || null); setHtml(text) }
      } catch (e: any) { if (on) setErr(e?.message || "Could not open this topic.") }
    })()
    return () => { on = false }
  }, [user, id])

  const page = useMemo(() => (html ? prepare(html) : ""), [html])

  const measure = useCallback(() => {
    const d = frame.current?.contentDocument
    if (d?.documentElement) setH(Math.max(400, Math.ceil(d.documentElement.scrollHeight)))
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

  if (err) return (
    <div className="mx-auto max-w-md p-10 text-center">
      <p className="text-sm text-muted-foreground">{err}</p>
      <Link href="/top-100" className="mt-4 inline-block text-sm font-bold text-primary">Back to Top 100 Topics</Link>
    </div>
  )
  if (!page) return <div className="flex h-[60vh] items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>

  // the member's email, faintly repeated over the page (not for admins)
  const wm = mark ? `url("data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='420' height='240'><text x='20' y='140' transform='rotate(-24 210 120)' font-family='sans-serif' font-size='17' fill='rgba(12,27,50,0.07)'>${mark.replace(/[<>&'"]/g, "")}</text></svg>`)}")` : undefined

  return (
    <div ref={box} className="mx-auto w-full max-w-[960px] bg-white pb-10">
      {pw > 0 && (
        <ZoomReader key={pw} plain pageWidth={pw}>
          <div ref={wrap}>
            <div style={{ position: "relative" }}>
              <iframe
                ref={frame}
                title="Topic"
                srcDoc={page}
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
              {wm && <div aria-hidden style={{ position: "absolute", inset: 0, backgroundImage: wm, pointerEvents: "none" }} />}
            </div>
          </div>
        </ZoomReader>
      )}
    </div>
  )
}
