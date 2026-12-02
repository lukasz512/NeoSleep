import { ref } from "vue";
import { reportCaught } from "@api";
import { apiFetch } from "./useApi";
import type { FeaturedResource, LibraryFileRef } from "../config/featuredResources";

/**
 * The library behind Resources (NEO-261): the list every role sees, and the
 * replace / history / restore calls only admin and manager may use. Module-level
 * like useFeaturedProgress so the cards and the counts read one list.
 */
const BASE = "/api/v1/library";

interface ItemDto {
  id: string;
  titleKey: string | null;
  title: string | null;
  subtitleKey: string | null;
  language: string;
  versionId: string;
  versionNo: number;
  slides: number;
  editionDate: string | null;
  file: LibraryFileRef | null;
  cover: LibraryFileRef | null;
}

export interface LibraryVersion {
  versionId: string;
  versionNo: number;
  isCurrent: boolean;
  slides: number;
  editionDate: string | null;
  sizeBytes: number | null;
  filename: string | null;
  uploadedAt: string | null;
  uploadedBy: string | null;
  file: LibraryFileRef | null;
  cover: LibraryFileRef | null;
}

export interface ReplaceInput {
  pdf: File;
  cover: Blob | null;
  slides: number;
}

const items = ref<FeaturedResource[]>([]);

function toResource(dto: ItemDto): FeaturedResource {
  return {
    id: dto.id,
    titleKey: dto.titleKey ?? "",
    title: dto.title,
    subtitleKey: dto.subtitleKey ?? undefined,
    language: dto.language,
    versionId: dto.versionId,
    versionNo: dto.versionNo,
    slides: dto.slides,
    editionDate: dto.editionDate ?? undefined,
    file: dto.file,
    cover: dto.cover,
  };
}

function upsert(dto: ItemDto): void {
  const next = toResource(dto);
  const at = items.value.findIndex((i) => i.id === next.id);
  if (at === -1) items.value = [...items.value, next];
  else items.value = items.value.map((i, idx) => (idx === at ? next : i));
}

async function load(): Promise<void> {
  try {
    const res = await apiFetch(`${BASE}/items`, { handleErrors: false });
    if (!res.ok) return;
    const data = (await res.json()) as { items: ItemDto[] };
    items.value = data.items.map(toResource);
  } catch (err) {
    reportCaught(err, { where: "useLibrary.load" });
  }
}

/** Uploads a new version; resolves with the previous version id (for undo). */
async function replace(slug: string, input: ReplaceInput): Promise<string | undefined> {
  const previous = items.value.find((i) => i.id === slug)?.versionId;
  const body = new FormData();
  body.append("pdf", input.pdf, input.pdf.name);
  if (input.cover) body.append("cover", input.cover, "cover.jpg");
  body.append("slides", String(input.slides));
  const res = await apiFetch(`${BASE}/items/${encodeURIComponent(slug)}/versions`, { method: "POST", body, handleErrors: false });
  if (!res.ok) throw new Error(`replace failed: ${res.status}`);
  upsert(((await res.json()) as { item: ItemDto }).item);
  return previous;
}

async function restore(slug: string, versionId: string): Promise<void> {
  const res = await apiFetch(`${BASE}/items/${encodeURIComponent(slug)}/versions/${encodeURIComponent(versionId)}/restore`, {
    method: "POST",
    handleErrors: false,
  });
  if (!res.ok) throw new Error(`restore failed: ${res.status}`);
  upsert(((await res.json()) as { item: ItemDto }).item);
}

async function history(slug: string): Promise<LibraryVersion[]> {
  const res = await apiFetch(`${BASE}/items/${encodeURIComponent(slug)}/versions`, { handleErrors: false });
  if (!res.ok) throw new Error(`history failed: ${res.status}`);
  return ((await res.json()) as { versions: LibraryVersion[] }).versions;
}

/** Adds a brand-new file (admin/manager): the PDF, its cover and slide count, and a free-text title. */
async function create(input: ReplaceInput & { title: string }): Promise<string> {
  const body = new FormData();
  body.append("pdf", input.pdf, input.pdf.name);
  if (input.cover) body.append("cover", input.cover, "cover.jpg");
  body.append("slides", String(input.slides));
  body.append("title", input.title);
  const res = await apiFetch(`${BASE}/items`, { method: "POST", body, handleErrors: false });
  if (!res.ok) throw new Error(`create failed: ${res.status}`);
  const dto = ((await res.json()) as { item: ItemDto }).item;
  upsert(dto);
  return dto.id;
}

async function rename(slug: string, title: string): Promise<void> {
  const res = await apiFetch(`${BASE}/items/${encodeURIComponent(slug)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title }),
    handleErrors: false,
  });
  if (!res.ok) throw new Error(`rename failed: ${res.status}`);
  upsert(((await res.json()) as { item: ItemDto }).item);
}

async function remove(slug: string): Promise<void> {
  const res = await apiFetch(`${BASE}/items/${encodeURIComponent(slug)}`, { method: "DELETE", handleErrors: false });
  if (!res.ok) throw new Error(`delete failed: ${res.status}`);
  items.value = items.value.filter((i) => i.id !== slug);
}

export function useLibrary() {
  return { items, load, replace, restore, history, create, rename, remove };
}
