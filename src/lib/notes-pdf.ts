// Admin tool: turns Rapid Revision Notes chapter pages into PDF files using the browser's own print engine.
// The text stays sharp (not a picture) and the page looks exactly as it does on screen.
// The browser's print window opens: choose "Save as PDF" as the destination.

type Who = { getIdToken: () => Promise<string> }
export type NoteRef = { id: string; title: string; subjectName?: string; label?: string }

const PRINT_CSS =
  "@page{size:A4;margin:10mm}" +
  "html,body{background:#fff!important}" +
  "*{-webkit-print-color-adjust:exact;print-color-adjust:exact}" +
  "img,svg,table,tr,pre,figure,blockquote{break-inside:avoid;page-break-inside:avoid}" +
  "img,svg{max-width:100%;height:auto}" +
  "h1,h2,h3,h4{break-after:avoid;page-break-after:avoid}"

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
export const safeName = (s: string) => s.replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 120) || "notes"

export function chapterFileName(n: NoteRef): string {
  return safeName((n.subjectName ? n.subjectName + " - " : "") + (n.label ? "Ch " + n.label + " " : "") + n.title)
}

/** Downloads one chapter page (admins may open hidden chapters too). */
export async function fetchChapterHtml(user: Who, id: string): Promise<string> {
  const idToken = await user.getIdToken()
  const res = await fetch("/api/notes/docs/open", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ idToken, id }) })
  const out = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(out.error || "Could not open this chapter.")
  const file = await fetch(out.url)
  if (!file.ok) throw new Error("Could not load this chapter. Please try again.")
  return file.text()
}

/** Adds the print rules and the file name (the title becomes the default name of the PDF). */
export function forPrint(html: string, title: string): string {
  const tag = "<title>" + esc(title) + "</title><style>" + PRINT_CSS + "</style>"
  const clean = html.replace(/<title[^>]*>[\s\S]*?<\/title>/i, "")
  return /<\/head>/i.test(clean) ? clean.replace(/<\/head>/i, tag + "</head>") : "<head>" + tag + "</head>" + clean
}

/** Joins several chapter pages into one document, each chapter starting on a new page. */
export function mergeChapters(pages: string[], title: string): string {
  const styles = new Set<string>()
  let body = ""
  pages.forEach((p, i) => {
    for (const m of Array.from(p.matchAll(/<style[^>]*>[\s\S]*?<\/style>/gi))) styles.add(m[0])
    const b = p.match(/<body([^>]*)>([\s\S]*?)<\/body>/i)
    const attrs = b ? b[1] : ""
    const inner = b ? b[2] : p.replace(/<head[\s\S]*?<\/head>/i, "")
    const brk = i > 0 ? ' style="break-before:page;page-break-before:always"' : ""
    body += "<section" + brk + "><div" + attrs + ">" + inner + "</div></section>"
  })
  return '<!doctype html><html><head><meta charset="utf-8"><title>' + esc(title) + "</title>" + Array.from(styles).join("") + "<style>" + PRINT_CSS + "</style></head><body>" + body + "</body></html>"
}

/** Opens the print window for this HTML. Resolves once the print window has been shown (or closed, on a computer). */
export function printHtml(html: string, title: string): Promise<void> {
  return new Promise((resolve) => {
    const f = document.createElement("iframe")
    f.setAttribute("sandbox", "allow-same-origin allow-modals")
    f.setAttribute("aria-hidden", "true")
    Object.assign(f.style, { position: "fixed", right: "0", bottom: "0", width: "794px", height: "1123px", border: "0", opacity: "0", pointerEvents: "none" })
    const prevTitle = document.title
    let cleaned = false
    const cleanup = () => { if (cleaned) return; cleaned = true; document.title = prevTitle; setTimeout(() => f.remove(), 1000) }
    f.onload = async () => {
      try {
        const w = f.contentWindow as Window
        const d = f.contentDocument as Document
        try { await (d as any).fonts?.ready } catch {}
        await Promise.all(Array.from(d.images).map((im) => (im.complete ? 0 : new Promise((r) => { im.onload = im.onerror = () => r(0) }))))
        await new Promise((r) => setTimeout(r, 400))
        document.title = title
        w.addEventListener("afterprint", cleanup)
        w.focus()
        w.print()
      } finally {
        resolve()
        setTimeout(cleanup, 10 * 60 * 1000)
      }
    }
    f.srcdoc = html
    document.body.appendChild(f)
  })
}

export async function printChapter(user: Who, n: NoteRef): Promise<void> {
  const name = chapterFileName(n)
  await printHtml(forPrint(await fetchChapterHtml(user, n.id), name), name)
}

export async function printSubject(user: Who, subjectName: string, list: NoteRef[], progress?: (done: number, total: number) => void): Promise<void> {
  const pages: string[] = []
  for (let i = 0; i < list.length; i++) {
    progress?.(i, list.length)
    pages.push(await fetchChapterHtml(user, list[i].id))
  }
  progress?.(list.length, list.length)
  const name = safeName(subjectName + " - Rapid Revision Notes")
  await printHtml(mergeChapters(pages, name), name)
}
