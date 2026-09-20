export const INSTAGRAM_STORAGE_KEY = "banner-instagram";

export type InstagramItem = {
  id: string;
  url: string;
  title?: string;
  enabled?: boolean;
  startAt?: string;
  durationSeconds?: number;
  order?: number;
  createdAt?: number;
};

export function isInstagramUrl(url: string): boolean {
  return /^https?:\/\/(?:www\.)?instagram\.com\/(?:reel|reels|p|tv|stories)\//i.test(url.trim());
}

export function instagramEmbedUrl(url: string): string {
  const clean = url.trim().replace(/\/$/, "");
  return clean.endsWith("/embed") ? clean : clean + "/embed";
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
