/**
 * HTML deck format (CORE-500): a deck is one HTML document. Every top-level `<section>` is a slide,
 * `<style>` blocks are the shared deck CSS, `<aside>` inside a slide holds the speaker notes and
 * `.fragment` elements are click steps. Pure functions, so they are tested without a browser UI.
 */

export interface DeckSlide {
  /** Outer HTML of the slide's `<section>`, sanitized, without its notes. */
  html: string;
  notes: string;
  /** How many `.fragment` click steps the slide has. */
  fragments: number;
}

export interface ParsedDeck {
  css: string;
  slides: DeckSlide[];
}

/** Where the audience is: which slide and how many of its fragments are revealed. */
export interface DeckPosition {
  slide: number;
  step: number;
}

const FORBIDDEN_TAGS = "script, iframe, object, embed, base, meta, link, form, frame, frameset";
const URL_ATTRS = ["src", "href", "xlink:href", "poster", "action", "formaction", "srcset", "data"];

function isExternalUrl(value: string): boolean {
  const v = value.trim().toLowerCase();
  return /^(?:[a-z][a-z0-9+.-]*:)?\/\//.test(v) || /^(?:javascript|vbscript):/.test(v) || (/^[a-z][a-z0-9+.-]*:/.test(v) && !v.startsWith("data:image/"));
}

/** Drops @import and any url() that does not stay inside the page (data: images are fine). */
export function sanitizeCss(css: string): string {
  return css
    .replace(/@import[^;]*;?/gi, "")
    .replace(/url\(\s*(['"]?)([^)'"]*)\1\s*\)/gi, (match, _quote: string, target: string) =>
      isExternalUrl(target) ? "none" : match
    );
}

function stripComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, "");
}

/**
 * A slide is drawn in a shadow root, where `:root`, `html` and `body` match nothing. Points those rules at
 * the shadow host (variables) and the canvas around the slide (colour, font), so a deck looks as authored.
 */
export function scopeCss(css: string): string {
  return stripComments(css)
    .replace(/:root(?![\w-])/g, ":host")
    .replace(/(^|[{},])(\s*)(?:html\s+body|html|body)(?![\w-])(?=[^{}();]*[{,])/g, "$1$2.canvas");
}

/**
 * Only one slide is in the DOM, so the counters that `section` rules advance (the page number) start where this
 * slide would be in the full deck. Counters of list items and the like are left alone.
 */
export function counterReset(css: string, slideNumber: number): string {
  const names = new Set<string>();
  for (const [, selectors, body] of stripComments(css).matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!selectors.split(",").some((s) => /^section(?:[.#:[][^\s>+~]*)?$/i.test(s.trim()))) continue;
    for (const [, name] of body.matchAll(/counter-increment\s*:\s*([a-z_][\w-]*)/gi)) names.add(name);
  }
  names.delete("none");
  return Array.from(names, (name) => `${name} ${slideNumber - 1}`).join(" ");
}

function sanitizeElement(root: Element): void {
  root.querySelectorAll(FORBIDDEN_TAGS).forEach((el) => el.remove());
  const all = [root, ...Array.from(root.querySelectorAll("*"))];
  for (const el of all) {
    for (const attr of Array.from(el.attributes)) {
      const name = attr.name.toLowerCase();
      if (name.startsWith("on") || name === "srcdoc") {
        el.removeAttribute(attr.name);
      } else if (URL_ATTRS.includes(name) && isExternalUrl(attr.value)) {
        el.removeAttribute(attr.name);
      } else if (name === "style" && /expression\s*\(|@import/i.test(attr.value)) {
        el.removeAttribute(attr.name);
      } else if (name === "style") {
        el.setAttribute("style", sanitizeCss(attr.value));
      }
    }
  }
  root.querySelectorAll("style").forEach((el) => {
    el.textContent = sanitizeCss(el.textContent ?? "");
  });
}

export function parseDeck(html: string): ParsedDeck {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const css = Array.from(doc.querySelectorAll("style"))
    .map((el) => sanitizeCss(el.textContent ?? ""))
    .join("\n");
  const sections = Array.from(doc.body.querySelectorAll("section")).filter(
    (el) => !el.parentElement?.closest("section")
  );
  const slides = sections.map((section): DeckSlide => {
    const notes = Array.from(section.querySelectorAll("aside"))
      .map((el) => (el.textContent ?? "").trim())
      .filter(Boolean)
      .join("\n\n");
    const clone = section.cloneNode(true) as Element;
    clone.querySelectorAll("aside").forEach((el) => el.remove());
    sanitizeElement(clone);
    clone.querySelectorAll("style").forEach((el) => el.remove());
    return { html: clone.outerHTML, notes, fragments: clone.querySelectorAll(".fragment").length };
  });
  return { css, slides };
}

/** True when a presentation file is an HTML deck (the path ends in .html or .htm, query ignored). */
export function isHtmlDeckUrl(url: string): boolean {
  const path = url.split(/[?#]/)[0].toLowerCase();
  return path.endsWith(".html") || path.endsWith(".htm");
}

/**
 * One Next or Back. Next reveals a fragment first, then moves to the next slide with none revealed.
 * Back hides a fragment first, then returns to the previous slide fully revealed. `fragments[i]` is the
 * step count of slide i. Past either end the position stays where it is.
 */
export function advance(pos: DeckPosition, delta: 1 | -1, fragments: number[]): DeckPosition {
  if (delta === 1) {
    if (pos.step < (fragments[pos.slide] ?? 0)) return { slide: pos.slide, step: pos.step + 1 };
    if (pos.slide < fragments.length - 1) return { slide: pos.slide + 1, step: 0 };
    return pos;
  }
  if (pos.step > 0) return { slide: pos.slide, step: pos.step - 1 };
  if (pos.slide > 0) return { slide: pos.slide - 1, step: fragments[pos.slide - 1] ?? 0 };
  return pos;
}

/** mm:ss, the speaker timer. */
export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}
