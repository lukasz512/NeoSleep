import { getApiUrl } from "./env";

/**
 * Own documents shown as the first group on Resources, as cards like the
 * webinar cards (NEO-242). They come from the library API (NEO-261): the two
 * seeded ones are static files in apps/pwa/public/files/, a replaced one is a
 * stored file behind a signed API url. Never put static files in a folder named
 * like an app route: the server would answer that route with a 403 on reload.
 * Opened state per user: API /resources/documents (ids are library slugs).
 */
export interface LibraryFileRef {
  source: "static" | "stored";
  /** Static: path under the app's public folder. Stored: signed API path. */
  url: string;
}

export interface FeaturedResource {
  id: string;
  titleKey: string;
  /** Free-text name set by an admin/manager (NEO-261); wins over titleKey. */
  title?: string | null;
  /** Meta line under the title when there is no edition date and the file is not opened yet. */
  subtitleKey?: string;
  file: LibraryFileRef | null;
  /** Cover image (first slide). */
  cover: LibraryFileRef | null;
  /** Slide count shown on the cover. */
  slides: number;
  /** Language code of the content, shown like a webinar's language. */
  language: string;
  /** ISO date (YYYY-MM-DD) of the current edition; the card says "New" for 30 days after it. */
  editionDate?: string;
  versionId?: string;
  versionNo?: number;
}

function withBase(path: string, base: string): string {
  return `${base.endsWith("/") ? base : `${base}/`}${path.replace(/^\/+/, "")}`;
}

function refHref(ref: LibraryFileRef | null, base: string): string {
  if (!ref) return "";
  if (ref.source === "static") return withBase(ref.url, base);
  if (/^https?:\/\//.test(ref.url)) return ref.url;
  return `${getApiUrl().replace(/\/+$/, "")}${ref.url}`;
}

export function featuredResourceHref(resource: FeaturedResource, base: string = import.meta.env.BASE_URL): string {
  return refHref(resource.file, base);
}

export function featuredCoverHref(resource: FeaturedResource, base: string = import.meta.env.BASE_URL): string {
  return refHref(resource.cover, base);
}

const NEW_EDITION_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

/** True from the edition date (UTC midnight) until 30 days after it. */
export function isNewEdition(editionDate: string | undefined, now: Date): boolean {
  if (!editionDate) return false;
  const age = now.getTime() - new Date(editionDate).getTime();
  return age >= 0 && age <= NEW_EDITION_DAYS * DAY_MS;
}
