export const MEDIA_STORAGE_KEY = "banner-media";

export type MediaItem = {
  id: string;
  name: string;
  type: "image" | "pdf";
  dataUrl: string;
  size: number;
  duration?: number; // segundos de exibição
};

export const DEFAULT_MEDIA_DURATION = 8;

export const MAX_MEDIA_SIZE = 4 * 1024 * 1024; // 4MB

export function isAcceptedMedia(file: File): "image" | "pdf" | null {
  if (file.type.startsWith("image/")) return "image";
  if (file.type === "application/pdf") return "pdf";
  return null;
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export function loadMedia(): MediaItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(MEDIA_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as MediaItem[]) : [];
  } catch {
    return [];
  }
}

export function saveMedia(items: MediaItem[]) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(MEDIA_STORAGE_KEY, JSON.stringify(items));
}

export function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
