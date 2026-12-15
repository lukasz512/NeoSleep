/**
 * Import and export of HTML decks (CORE-519). Pure functions, tested without a browser UI.
 *
 * Import accepts what an Artifact Slides deck is made of: `deck.css`, `deck.json` (slide order) and
 * `slides/*.html`, or a single finished deck `.html`. Images that sit next to it are inlined as data
 * URLs, so a deck is one self-contained document and needs no file storage.
 */
import { parseDeck, type ParsedDeck } from "./htmlDeck";

export interface ImportFile {
  /** File name, with its folder when the browser gives one (`slides/01-intro.html`). */
  name: string;
  /** Text content for html / css / json files. */
  text?: string;
  /** `data:` URL for image files. */
  dataUrl?: string;
}

const baseName = (path: string): string => path.split(/[\\/]/).pop() ?? path;

/** Replaces every src / url() whose file name matches an imported image with that image's data URL. */
export function inlineImages(html: string, images: Map<string, string>): string {
  if (images.size === 0) return html;
  const swap = (target: string): string | null => {
    const raw = target.split(/[?#]/)[0] ?? "";
    let clean = raw;
    try {
      clean = decodeURIComponent(raw);
    } catch {
      // benign: malformed percent escape, match on the raw name
    }
    return images.get(baseName(clean).toLowerCase()) ?? null;
  };
  return html
    .replace(/(\s(?:src|poster|href)=)(["'])([^"']+)\2/gi, (m, attr: string, q: string, target: string) => {
      const found = swap(target);
      return found ? `${attr}${q}${found}${q}` : m;
    })
    .replace(/url\(\s*(['"]?)([^)'"]+)\1\s*\)/gi, (m, _q: string, target: string) => {
      const found = swap(target);
      return found ? `url("${found}")` : m;
    });
}

function slideOrder(json: string | undefined, slideFiles: ImportFile[]): ImportFile[] {
  const byBase = new Map(slideFiles.map((f) => [baseName(f.name).toLowerCase(), f]));
  if (json) {
    try {
      const parsed: unknown = JSON.parse(json);
      const list = Array.isArray(parsed) ? parsed : (parsed as { slides?: unknown })?.slides;
      if (Array.isArray(list)) {
        const ordered = list
          .map((entry) => {
            const raw = typeof entry === "string" ? entry : ((entry as { file?: unknown; path?: unknown })?.file ?? (entry as { path?: unknown })?.path);
            return typeof raw === "string" ? byBase.get(baseName(raw).toLowerCase()) : undefined;
          })
          .filter((f): f is ImportFile => f !== undefined);
        if (ordered.length > 0) return ordered;
      }
    } catch {
      // benign: an unreadable deck.json only loses the order, the files are then sorted by name
    }
  }
  return [...slideFiles].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
}

/** Turns the picked files into one deck document. Throws `Error("no-slides")` when there is no slide. */
export function assembleDeck(files: ImportFile[]): string {
  const images = new Map<string, string>();
  for (const f of files) if (f.dataUrl) images.set(baseName(f.name).toLowerCase(), f.dataUrl);
  const textFiles = files.filter((f) => f.text !== undefined);

  const htmlFiles = textFiles.filter((f) => /\.html?$/i.test(f.name));
  const isParts = textFiles.some((f) => /\.css$/i.test(f.name) || baseName(f.name).toLowerCase() === "deck.json");
  const whole = htmlFiles.length === 1 && !isParts && /<section[\s>]/i.test(htmlFiles[0]?.text ?? "") ? htmlFiles[0] : undefined;
  if (whole) return inlineImages(whole.text ?? "", images);

  const slides = slideOrder(
    textFiles.find((f) => baseName(f.name).toLowerCase() === "deck.json")?.text,
    textFiles.filter((f) => /\.html?$/i.test(f.name))
  );
  if (slides.length === 0) throw new Error("no-slides");
  const css = textFiles.filter((f) => /\.css$/i.test(f.name)).map((f) => f.text ?? "").join("\n");
  const body = slides
    .map((f) => {
      const html = f.text ?? "";
      return /<section[\s>]/i.test(html) ? html : `<section>${html}</section>`;
    })
    .join("\n");
  return inlineImages(`<!doctype html><html><head><meta charset="utf-8"><style>${css}</style></head><body>\n${body}\n</body></html>`, images);
}

/** One document with every slide on its own landscape page, for the browser's print-to-PDF. */
export function buildPrintHtml(deck: ParsedDeck, title: string): string {
  const escaped = title.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const pages = deck.slides.map((s) => `<div class="page">${s.html}</div>`).join("\n");
  return `<!doctype html><html><head><meta charset="utf-8"><title>${escaped}</title><style>
@page{size:1920px 1080px;margin:0}
html,body{margin:0;background:#000}
.page{position:relative;width:1920px;height:1080px;overflow:hidden;break-after:page;page-break-after:always}
.page>section{position:absolute;inset:0;width:1920px;height:1080px;overflow:hidden;display:flex;flex-direction:column}
.fragment{opacity:1!important;transform:none!important}
*{animation:none!important;-webkit-print-color-adjust:exact;print-color-adjust:exact}
${deck.css}
</style></head><body>${pages}</body></html>`;
}

/** Convenience for the editor: the parsed deck of a source, or null when it has no slide. */
export function tryParseDeck(source: string): ParsedDeck | null {
  if (!source.trim()) return null;
  const deck = parseDeck(source);
  return deck.slides.length > 0 ? deck : null;
}
