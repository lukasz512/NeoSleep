/**
 * Pure matching rules for the document inbox (CORE-484, decision D2): proposals are built
 * from the FILE NAME only. The document content never leaves NeoSleep and is never read.
 */

/** Words that say what a file is, not whose it is. Compared lower-cased and without accents. */
const STOPWORDS = new Set([
  "pdf", "jpg", "jpeg", "png", "heic", "img", "image", "scan", "skan", "foto", "photo", "copy", "kopia", "final", "nowy", "nuevo", "new",
  "wynik", "wyniki", "badanie", "badania", "skierowanie", "zgoda", "karta", "dokument", "document", "documento", "plik", "file",
  "estudio", "estudios", "resultado", "resultados", "orden", "receta", "consentimiento", "informe", "paciente", "pacjent", "pacjenta",
  "polisomnografia", "poligrafia", "whatsapp", "screenshot", "image", "imagen",
]);

const MIN_TOKEN_CHARS = 3;
const MAX_TOKENS = 4;

function fold(s: string): string {
  return s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

/** Name-like words from a file name: no extension, no digits, no document-type words. */
export function nameTokensFromFilename(filename: string): string[] {
  const base = filename.replace(/\.[A-Za-z0-9]{1,5}$/, "");
  const seen = new Set<string>();
  const tokens: string[] = [];
  for (const raw of base.split(/[^\p{L}]+/u)) {
    const t = raw.trim();
    if (t.length < MIN_TOKEN_CHARS) continue;
    const key = fold(t);
    if (STOPWORDS.has(key) || seen.has(key)) continue;
    seen.add(key);
    tokens.push(t);
    if (tokens.length === MAX_TOKENS) break;
  }
  return tokens;
}

export interface RankedCandidate {
  id: string;
  /** How many different name words of the file hit this patient. */
  hits: number;
}

/** Patients ordered by how many of the file's name words they match (most first; ties keep input order). */
export function rankCandidates(hitsByToken: ReadonlyMap<string, readonly string[]>): RankedCandidate[] {
  const counts = new Map<string, number>();
  for (const ids of hitsByToken.values()) {
    for (const id of new Set(ids)) counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return [...counts.entries()].map(([id, hits]) => ({ id, hits })).sort((a, b) => b.hits - a.hits);
}

/**
 * True when one patient clearly leads: at least two name words matched (a surname alone is never
 * a match) and nobody else matches as many. Even then nothing is attached without a click.
 */
export function hasClearLeader(ranked: readonly RankedCandidate[]): boolean {
  const top = ranked[0];
  if (!top || top.hits < 2) return false;
  const second = ranked[1];
  return !second || second.hits < top.hits;
}

export const ALLOWED_INBOX_MIME_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/heic"] as const;
export const MAX_INBOX_FILE_BYTES = 10 * 1024 * 1024;

export function inboxFileRejection(mimeType: string, sizeBytes: number): "type" | "size" | null {
  if (!(ALLOWED_INBOX_MIME_TYPES as readonly string[]).includes(mimeType)) return "type";
  if (!Number.isInteger(sizeBytes) || sizeBytes <= 0 || sizeBytes > MAX_INBOX_FILE_BYTES) return "size";
  return null;
}
