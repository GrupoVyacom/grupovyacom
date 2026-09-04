export const VIDEOS_STORAGE_KEY = "banner-videos";

export type VideoItem = {
  id: string;
  url: string;
  youtubeId: string;
  /** Quando false, o item não é exibido no site. */
  enabled?: boolean;
  /** Horário de Brasília (HH:MM) a partir do qual o conteúdo passa a ser exibido. */
  startAt?: string;
  /** Ordem global de inclusão no painel. */
  createdAt?: number;
};

export function extractYouTubeId(url: string): string | null {
  const patterns = [
    /(?:youtube\.com\/watch\?(?:.*&)?v=)([\w-]{11})/,
    /(?:youtu\.be\/)([\w-]{11})/,
    /(?:youtube\.com\/(?:embed|shorts|live)\/)([\w-]{11})/,
  ];
  for (const p of patterns) {
    const m = url.match(p);
    if (m?.[1]) return m[1];
  }
  if (/^[\w-]{11}$/.test(url.trim())) return url.trim();
  return null;
}

export function loadVideos(): VideoItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(VIDEOS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as VideoItem[]) : [];
  } catch {
    return [];
  }
}

export function saveVideos(videos: VideoItem[]) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(VIDEOS_STORAGE_KEY, JSON.stringify(videos));
}

export function pickRandom(videos: VideoItem[]): VideoItem | null {
  if (videos.length === 0) return null;
  return videos[Math.floor(Math.random() * videos.length)] ?? null;
}

export function embedUrl(youtubeId: string, loop = false) {
  const params = new URLSearchParams({
    enablejsapi: "1",
    autoplay: "1",
    mute: "1",
    controls: "0",
    modestbranding: "1",
    rel: "0",
    playsinline: "1",
    showinfo: "0",
    hd: "1",
    vq: "hd2160",
  });
  if (loop) {
    params.set("loop", "1");
    params.set("playlist", youtubeId);
  }
  return `https://www.youtube.com/embed/${youtubeId}?${params.toString()}`;
}
