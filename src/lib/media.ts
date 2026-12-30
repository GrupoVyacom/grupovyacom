export const MEDIA_STORAGE_KEY = "banner-media";

export type MediaItem = {
  id: string;
  name: string;
  type: "image" | "pdf" | "video" | "url";
  url?: string;
  dataUrl?: string;
  blobKey?: string;
  mimeType?: string;
  size: number;
  duration?: number;
  enabled?: boolean;
  startAt?: string | undefined;
  /** Ordem definida manualmente no painel. */
  order?: number;
  /** Ordem global de inclusão no painel, usada como fallback. */
  createdAt?: number;
};

export const DEFAULT_MEDIA_DURATION = 8;
export const MAX_MEDIA_SIZE = 200 * 1024 * 1024;
export const MAX_VIDEO_SIZE = 300 * 1024 * 1024;
const VIDEO_EXTENSIONS = /\.(mp4|mov|m4v|webm|ogv|ogg|avi|wmv|flv|mkv|mpeg|mpg|3gp|3g2|ts|mts|m2ts|vob|asf|rm|rmvb|divx|f4v)$/i;

export function isAcceptedMedia(file: File): "image" | "pdf" | "video" | null {
  if (file.type.startsWith("video/")) return "video";
  if (file.type.startsWith("image/")) return "image";
  if (file.type === "application/pdf") return "pdf";
  if (VIDEO_EXTENSIONS.test(file.name)) return "video";
  return null;
}
export function maxSizeFor(type: "image" | "pdf" | "video") { return type === "video" ? MAX_VIDEO_SIZE : MAX_MEDIA_SIZE; }
export function readFileAsDataUrl(file: File): Promise<string> { return new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = () => reject(reader.error); reader.readAsDataURL(file); }); }
const DB_NAME = "banner-media-db";
const STORE = "files";
function openDb(): Promise<IDBDatabase> { return new Promise((resolve, reject) => { const req = indexedDB.open(DB_NAME, 1); req.onupgradeneeded = () => { const db = req.result; if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE); }; req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); }); }
function tx<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> { return openDb().then((db) => new Promise<T>((resolve, reject) => { const store = db.transaction(STORE, mode).objectStore(STORE); const req = run(store); req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); })); }
export async function putMediaBlob(key: string, blob: Blob) { await tx("readwrite", (s) => s.put(blob, key)); }
export async function getMediaBlob(key: string): Promise<Blob | null> { try { return (await tx<Blob | undefined>("readonly", (s) => s.get(key))) ?? null; } catch { return null; } }
export async function deleteMediaBlob(key: string) { try { await tx("readwrite", (s) => s.delete(key)); } catch {} }
export async function getMediaUrl(item: MediaItem): Promise<string | null> { if (item.blobKey) { const blob = await getMediaBlob(item.blobKey); if (blob) return URL.createObjectURL(blob); } return item.dataUrl ?? null; }
export async function requestPersistentStorage() {
  try {
    if (typeof navigator !== "undefined" && "storage" in navigator && "persist" in navigator.storage) await navigator.storage.persist();
  } catch {}
}

export function loadMedia(): MediaItem[] { if (typeof window === "undefined") return []; try { const raw = window.localStorage.getItem(MEDIA_STORAGE_KEY); if (!raw) return []; const parsed = JSON.parse(raw); return Array.isArray(parsed) ? (parsed as MediaItem[]) : []; } catch { return []; } }
export function saveMedia(items: MediaItem[]) { if (typeof window === "undefined") return; const metadata = items.map(({ dataUrl, ...item }) => item); try { window.localStorage.setItem(MEDIA_STORAGE_KEY, JSON.stringify(metadata)); } catch { /* Arquivos ficam no IndexedDB; metadados essenciais permanecem no limite do localStorage. */ } }
export function formatSize(bytes: number) { if (bytes < 1024) return `${bytes} B`; if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`; return `${(bytes / (1024 * 1024)).toFixed(1)} MB`; }
