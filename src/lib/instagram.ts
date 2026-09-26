export const INSTAGRAM_STORAGE_KEY = "banner-instagram";

export type InstagramType = "reel" | "post" | "story";

export type InstagramItem = {
  id: string;
  url: string;
  title?: string;
  type?: InstagramType;
  enabled?: boolean;
  startAt?: string | undefined;
  durationSeconds?: number;
  order?: number;
  createdAt?: number;
};

export function getInstagramType(url: string): InstagramType | null {
  const value = url.trim();
  if (/^https?:\/\/(?:www\.)?instagram\.com\/stories\//i.test(value)) return "story";
  if (/^https?:\/\/(?:www\.)?instagram\.com\/(?:reel|reels)\//i.test(value)) return "reel";
  if (/^https?:\/\/(?:www\.)?instagram\.com\/(?:p|tv)\//i.test(value)) return "post";
  return null;
}

export function isInstagramUrl(url: string): boolean {
  return getInstagramType(url) !== null;
}

export function instagramEmbedUrl(url: string): string {
  const clean = url.trim().replace(/\/$/, "");
  const normalized = clean.replace(/\/reels\//i, "/reel/");
  return normalized.endsWith("/embed") ? normalized : normalized + "/embed";
}

export function loadInstagram(): InstagramItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(INSTAGRAM_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as InstagramItem[]) : [];
  } catch {
    return [];
  }
}

export function saveInstagram(items: InstagramItem[]) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(INSTAGRAM_STORAGE_KEY, JSON.stringify(items));
}
