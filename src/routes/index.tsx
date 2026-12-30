import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Instagram, Lock, Pause, Play, RectangleHorizontal, RectangleVertical, RotateCw, SkipForward, Link2 } from "lucide-react";
import whatsappQr from "@/assets/whatsapp_qr.png.asset.json";
import { embedUrl, loadVideos, type VideoItem } from "@/lib/videos";
import { getInstagramType, loadInstagram, type InstagramItem } from "@/lib/instagram";
import { unlockSite } from "@/lib/gate.functions";
import { DEFAULT_MEDIA_DURATION, getMediaUrl, loadMedia, type MediaItem } from "@/lib/media";
import { isScheduleActive } from "@/lib/schedule";
import logoAsset from "@/assets/grupo_vyacom.png.asset.json";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Banner de Vídeos em Tela Cheia" },
      { name: "description", content: "Banner full screen que exibe os conteúdos na ordem global definida no painel." },
    ],
  }),
  component: Index,
});

type Slide =
  | { kind: "video"; id: string; video: VideoItem }
  | { kind: "instagram"; id: string; instagram: InstagramItem }
  | { kind: "media"; id: string; media: MediaItem };

function InstagramEmbed({ url, title }: { url: string; title?: string | undefined }) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;
    containerRef.current.innerHTML = "";
    const blockquote = document.createElement("blockquote");
    blockquote.className = "instagram-media";
    blockquote.setAttribute("data-instgrm-permalink", url);
    blockquote.setAttribute("data-instgrm-version", "14");
    blockquote.style.width = "100%";
    blockquote.style.maxWidth = "540px";
    blockquote.style.minWidth = "326px";
    blockquote.style.margin = "0 auto";
    containerRef.current.appendChild(blockquote);

    const process = () => {
      const api = (window as Window & { instgrm?: { Embeds?: { process?: () => void } } }).instgrm;
      api?.Embeds?.process?.();
    };

    const existing = document.querySelector('script[src="https://www.instagram.com/embed.js"]') as HTMLScriptElement | null;
    if (existing) {
      process();
    } else {
      const script = document.createElement("script");
      script.async = true;
      script.src = "https://www.instagram.com/embed.js";
      script.onload = process;
      document.body.appendChild(script);
    }

    return () => {
      if (containerRef.current) containerRef.current.innerHTML = "";
    };
  }, [url]);

  return (
    <div className="absolute inset-0 flex items-center justify-center overflow-auto bg-background p-4">
      <div ref={containerRef} aria-label={title ?? "Conteúdo do Instagram"} />
    </div>
  );
}

function formatTime(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const total = Math.floor(seconds);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

function orderOf(slide: Slide) {
  return slide.kind === "video" ? slide.video.order : slide.kind === "instagram" ? slide.instagram.order : slide.media.order;
}

function compareSlides(a: Slide, b: Slide) {
  const ao = Number.isFinite(orderOf(a)) ? Number(orderOf(a)) : Number.MAX_SAFE_INTEGER;
  const bo = Number.isFinite(orderOf(b)) ? Number(orderOf(b)) : Number.MAX_SAFE_INTEGER;
  if (ao !== bo) return ao - bo;
  const ac = a.kind === "video" ? (a.video.createdAt ?? 0) : a.kind === "instagram" ? (a.instagram.createdAt ?? 0) : (a.media.createdAt ?? 0);
  const bc = b.kind === "video" ? (b.video.createdAt ?? 0) : b.kind === "instagram" ? (b.instagram.createdAt ?? 0) : (b.media.createdAt ?? 0);
  if (ac !== bc) return ac - bc;
  return a.id.localeCompare(b.id);
}

function Index() {
  const [allSlides, setAllSlides] = useState<Slide[]>([]);
  const [tick, setTick] = useState(() => Date.now());
  const [isOnline, setIsOnline] = useState(() => typeof navigator === "undefined" ? true : navigator.onLine);
  const [index, setIndex] = useState(0);
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(true);
  const [vertical, setVertical] = useState(false);
  const [rotation, setRotation] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [mediaUrls, setMediaUrls] = useState<Record<string, string>>({});
  const [gateOpen, setGateOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [gateError, setGateError] = useState<string | null>(null);
  const [gateLoading, setGateLoading] = useState(false);

  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const controlsTimerRef = useRef<number | null>(null);
  const advancedRef = useRef(false);

  const showControlsTemporarily = useCallback(() => {
    setControlsVisible(true);
    if (controlsTimerRef.current !== null) window.clearTimeout(controlsTimerRef.current);
    controlsTimerRef.current = window.setTimeout(() => {
      setControlsVisible(false);
      controlsTimerRef.current = null;
    }, 10000);
  }, []);

  // O temporizador depende somente da atividade do usuário.
  // A troca automática de conteúdo NÃO reinicia os 10 segundos.
  useEffect(() => {
    showControlsTemporarily();

    const handlePointerMove = () => showControlsTemporarily();
    const handlePointerDown = () => showControlsTemporarily();

    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    window.addEventListener("pointerdown", handlePointerDown, { passive: true });

    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerdown", handlePointerDown);
      if (controlsTimerRef.current !== null) {
        window.clearTimeout(controlsTimerRef.current);
        controlsTimerRef.current = null;
      }
    };
  }, [showControlsTemporarily]);

  const loadAllSlides = useCallback(() => {
    const videos = loadVideos().filter((v) => v.enabled !== false);
    const instagram = loadInstagram().filter((m) => m.enabled !== false);
    const media = loadMedia().filter((m) => m.enabled !== false);
    const combined: Slide[] = [
      ...videos.map((v) => ({ kind: "video" as const, id: v.id, video: v })),
      ...instagram.map((m) => ({ kind: "instagram" as const, id: m.id, instagram: m })),
      ...media.map((m) => ({ kind: "media" as const, id: m.id, media: m })),
    ];
    combined.sort(compareSlides);
    setAllSlides(combined);
    setIndex(0);
    setReady(true);
  }, []);

  useEffect(() => {
    loadAllSlides();
    const goOnline = () => {
      setIsOnline(true);
      loadAllSlides();
      setTick(Date.now());
    };
    const goOffline = () => setIsOnline(false);
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, [loadAllSlides]);

  useEffect(() => {
    const id = window.setInterval(() => setTick(Date.now()), 15000);
    return () => window.clearInterval(id);
  }, []);

  const slides = useMemo(
    () =>
      allSlides
        .filter((s) => isOnline || s.kind === "media")
        .filter((s) =>
          isScheduleActive(
            s.kind === "video" ? s.video.startAt : s.kind === "instagram" ? s.instagram.startAt : s.media.startAt,
            new Date(tick),
          ),
        )
        .sort(compareSlides),
    [allSlides, tick, isOnline],
  );

  useEffect(() => {
    if (index >= slides.length) setIndex(0);
  }, [index, slides.length]);

  useEffect(() => {
    let cancelled = false;
    const created: string[] = [];
    (async () => {
      const entries: Record<string, string> = {};
      for (const s of slides) {
        if (s.kind !== "media") continue;
        const url = await getMediaUrl(s.media);
        if (url) {
          entries[s.media.id] = url;
          if (url.startsWith("blob:")) created.push(url);
        }
      }
      if (!cancelled) setMediaUrls(entries);
    })();
    return () => {
      cancelled = true;
      created.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [slides]);

  const slide = slides[index] ?? null;

  const command = useCallback(
    (func: "playVideo" | "pauseVideo" | "seekTo", args: unknown[] = []) => {
      iframeRef.current?.contentWindow?.postMessage(
        JSON.stringify({ event: "command", func, args }),
        "*",
      );
    },
    [],
  );

  const next = useCallback(() => {
    if (slides.length === 0) return;
    advancedRef.current = true;
    // Avança sequencialmente e, ao chegar ao último item,
    // reinicia automaticamente no primeiro da mesma ordem.
    setIndex((current) => (current + 1) % slides.length);
    setPlaying(true);
  }, [slides.length]);

  useEffect(() => {
    if (!slide || slide.kind !== "video") return;
    setCurrentTime(0);
    const limit = Math.max(1, slide.video.durationSeconds ?? (slide.video.durationMinutes ? slide.video.durationMinutes * 60 : DEFAULT_MEDIA_DURATION));
    setDuration(limit);
    advancedRef.current = false;
    const startedAtRef = { value: performance.now() };

    const onMessage = (event: MessageEvent) => {
      if (typeof event.data !== "string" || !event.origin.includes("youtube.com")) return;
      try {
        const info = JSON.parse(event.data)?.info;
        if (!info) return;
        if (typeof info.currentTime === "number") setCurrentTime(info.currentTime);
        if (typeof info.playerState === "number" && info.playerState === 1) setPlaying(true);
      } catch {
        // Ignora mensagens inválidas do YouTube.
      }
    };

    window.addEventListener("message", onMessage);
    const interval = window.setInterval(() => {
      iframeRef.current?.contentWindow?.postMessage(
        JSON.stringify({ event: "listening", id: slide.id }),
        "*",
      );
    }, 500);

    const timer = window.setInterval(() => {
      if (advancedRef.current || !playing) return;
      const elapsed = (performance.now() - startedAtRef.value) / 1000;
      setCurrentTime(Math.min(limit, elapsed));
      if (elapsed >= limit) {
        advancedRef.current = true;
        next();
      }
    }, 100);

    return () => {
      window.removeEventListener("message", onMessage);
      window.clearInterval(interval);
      window.clearInterval(timer);
    };
  }, [slide, next, playing]);

  useEffect(() => {
    if (!slide || slide.kind !== "instagram") return;
    setCurrentTime(0);
    const total = Math.max(1, slide.instagram.durationSeconds ?? 8);
    setDuration(total);
    if (!playing) return;
    const timer = window.setInterval(() => setCurrentTime((current) => { if (current + 0.25 >= total) { next(); return 0; } return current + 0.25; }), 250);
    return () => window.clearInterval(timer);
  }, [slide, playing, next]);

  useEffect(() => {
    if (!slide || slide.kind !== "media" || slide.media.type === "video") return;
    setCurrentTime(0);
    const total = slide.media.duration ?? DEFAULT_MEDIA_DURATION;
    setDuration(total);
    if (!playing) return;
    const interval = window.setInterval(
      () =>
        setCurrentTime((current) => {
          if (current + 0.25 >= total) {
            next();
            return 0;
          }
          return current + 0.25;
        }),
      250,
    );
    return () => window.clearInterval(interval);
  }, [slide, playing, next]);

  useEffect(() => {
    if (!slide || slide.kind !== "media" || slide.media.type !== "video") return;
    const total = Math.max(1, slide.media.duration ?? DEFAULT_MEDIA_DURATION);
    setCurrentTime(0);
    setDuration(total);
    setPlaying(true);
    advancedRef.current = false;

    const startedAt = performance.now();
    const timer = window.setInterval(() => {
      if (advancedRef.current || !playing) return;
      const elapsed = (performance.now() - startedAt) / 1000;
      setCurrentTime(Math.min(total, elapsed));
      if (elapsed >= total) {
        advancedRef.current = true;
        next();
      }
    }, 100);

    return () => window.clearInterval(timer);
  }, [slide?.id, slide?.kind, slide?.kind === "media" ? slide.media.type : undefined, slide?.kind === "media" ? slide.media.duration : undefined, playing, next]);

  useEffect(() => {
    const element = videoRef.current;
    if (!element) return;
    if (playing) void element.play().catch(() => undefined);
    else element.pause();
  }, [playing, slide]);

  const togglePlay = () => {
    showControlsTemporarily();
    if (slide?.kind === "video") command(playing ? "pauseVideo" : "playVideo");
    setPlaying((current) => !current);
  };

  const seek = (event: React.MouseEvent<HTMLDivElement>) => {
    if (!duration) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const ratio = Math.min(Math.max((event.clientX - rect.left) / rect.width, 0), 1);
    const time = ratio * duration;
    if (slide?.kind === "video") command("seekTo", [time, true]);
    if (videoRef.current) videoRef.current.currentTime = time;
    setCurrentTime(time);
    showControlsTemporarily();
  };

  async function submitGate(event: React.FormEvent) {
    event.preventDefault();
    if (gateLoading) return;
    setGateError(null);
    setGateLoading(true);
    try {
      const result = await unlockSite({ data: { password } });
      if (!result.ok) {
        setGateError("Senha incorreta. Tente novamente.");
        return;
      }
      window.location.href = "/admin?tab=media";
    } catch {
      setGateError("Não foi possível validar a senha. Tente novamente.");
    } finally {
      setGateLoading(false);
    }
  }

  const openGate = () => {
    showControlsTemporarily();
    setGateOpen(true);
    setPassword("");
    setGateError(null);
  };

  const swapped = rotation % 180 !== 0;
  const boxW = swapped ? "100vh" : "100vw";
  const boxH = swapped ? "100vw" : "100vh";

  return (
    <main className="min-h-screen bg-background">
      <h1 className="sr-only">Banner de vídeos em tela cheia</h1>
      <section className="relative h-screen w-full overflow-hidden bg-background">
        {slide ? (
          <>
            <div
              style={{
                width: boxW,
                height: boxH,
                transform: `translate(-50%, -50%) rotate(${rotation}deg)`,
              }}
              className="absolute left-1/2 top-1/2 overflow-hidden"
            >
              {slide.kind === "video" ? (
                <iframe
                  key={slide.id}
                  ref={iframeRef}
                  title="Vídeo em destaque"
                  src={embedUrl(slide.video.youtubeId, slides.length < 2)}
                  allow="autoplay; encrypted-media; picture-in-picture"
                  allowFullScreen
                  style={{
                    width: `max(${boxW}, calc(${boxH} * ${vertical ? "9 / 16" : "16 / 9"}))`,
                    height: `max(${boxH}, calc(${boxW} * ${vertical ? "16 / 9" : "9 / 16"}))`,
                    transform: "translate(-50%, -50%)",
                  }}
                  className="pointer-events-none absolute left-1/2 top-1/2 border-0"
                />
              ) : slide.kind === "instagram" ? (
                getInstagramType(slide.instagram.url) === "story" ? (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-background p-8 text-center">
                    <Instagram className="h-12 w-12" />
                    <p className="max-w-lg text-lg font-semibold">Stories do Instagram não podem ser incorporados diretamente neste site.</p>
                    <a href={slide.instagram.url} target="_blank" rel="noopener noreferrer" className="rounded-md bg-foreground px-4 py-2 text-sm font-medium text-background">ABRIR NO INSTAGRAM</a>
                  </div>
                ) : (
                  <InstagramEmbed url={slide.instagram.url} title={slide.instagram.title} />
                )
              ) : slide.media.type === "video" ? (
                <video
                  key={slide.id}
                  ref={videoRef}
                  src={mediaUrls[slide.media.id] ?? slide.media.dataUrl}
                  autoPlay
                  muted
                  playsInline
                  loop={slides.length < 2}
                  onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
                  onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                  className="absolute inset-0 h-full w-full object-cover"
                />
              ) : slide.media.type === "image" ? (
                <img
                  key={slide.id}
                  src={mediaUrls[slide.media.id] ?? slide.media.dataUrl}
                  alt={slide.media.name}
                  decoding="sync"
                  loading="eager"
                  className="absolute inset-0 h-full w-full object-cover"
                />
              ) : slide.media.type === "url" ? (
                <iframe
                  key={slide.id}
                  title={slide.media.name}
                  src={slide.media.url}
                  className="absolute inset-0 h-full w-full border-0"
                />
              ) : (
                <iframe
                  key={slide.id}
                  title={slide.media.name}
                  src={mediaUrls[slide.media.id] ?? slide.media.dataUrl}
                  className="absolute inset-0 h-full w-full border-0"
                />
              )}
            </div>

            <div
              onClick={(event) => {
                event.stopPropagation();
                showControlsTemporarily();
                togglePlay();
              }}
              aria-hidden="true"
              className="absolute inset-0 z-10 cursor-pointer"
            />
          </>
        ) : (
          ready && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-6 px-6 text-center">
              <div className="rounded-xl bg-background p-6 shadow-lg">
                <img src={logoAsset.url} alt="Grupo Vyacom" className="max-h-[35vh] w-auto max-w-full object-contain" />
              </div>
              <div className="flex max-w-md flex-col items-center gap-1">
                <p className="text-lg font-medium text-foreground">Fred Moreira, Diretor de Projetos</p>
                <p className="text-2xl font-bold text-foreground">(71) 98827-2675</p>
                <a
                  href="https://wa.me/+5571988272675"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-4 inline-flex items-center justify-center gap-2 rounded-md bg-[#25D366] px-4 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90"
                >
                  <Link2 className="h-4 w-4" />
                  WhatsApp
                </a>
                <a
                  href="https://wa.me/+5571988272675"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-4 inline-flex"
                >
                  <img src={whatsappQr.url} alt="QR Code WhatsApp" className="h-32 w-32 rounded-md object-contain" />
                </a>
                <button
                  type="button"
                  onClick={openGate}
                  className="mt-6 inline-flex items-center justify-center gap-2 rounded-md bg-foreground px-4 py-2 text-sm font-medium text-background transition-opacity hover:opacity-90"
                >
                  <Lock className="h-4 w-4" />
                  PAINEL DE CONTROLE
                </button>
              </div>
            </div>
          )
        )}

        {slide && (
          <div
            className={`absolute inset-x-0 bottom-0 z-20 px-4 pb-4 transition-opacity duration-300 ${
              controlsVisible ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0"
            }`}
          >
            <div className="mb-3 flex items-center gap-3">
              <span className="w-12 text-right text-xs font-medium text-background/90 tabular-nums drop-shadow">
                {formatTime(currentTime)}
              </span>
              <div
                onClick={seek}
                role="progressbar"
                aria-label="Progresso do conteúdo"
                aria-valuemin={0}
                aria-valuemax={Math.round(duration)}
                aria-valuenow={Math.round(currentTime)}
                className="group h-2 flex-1 cursor-pointer overflow-hidden rounded-full bg-foreground/25 backdrop-blur"
              >
                <div
                  className="h-full rounded-full bg-background transition-[width] duration-200"
                  style={{ width: duration ? `${Math.min((currentTime / duration) * 100, 100)}%` : "0%" }}
                />
              </div>
              <span className="w-12 text-xs font-medium text-background/90 tabular-nums drop-shadow">
                {formatTime(duration)}
              </span>
            </div>

            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    togglePlay();
                  }}
                  aria-label={playing ? "Pausar" : "Reproduzir"}
                  className="inline-flex items-center gap-2 rounded-md bg-foreground/90 px-3 py-1.5 text-xs font-medium text-background backdrop-blur transition-opacity hover:opacity-90"
                >
                  {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    showControlsTemporarily();
                    next();
                  }}
                  aria-label="Próximo"
                  className="inline-flex items-center gap-2 rounded-md bg-foreground/90 px-3 py-1.5 text-xs font-medium text-background backdrop-blur"
                >
                  <SkipForward className="h-4 w-4" />
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    showControlsTemporarily();
                    setVertical((v) => !v);
                  }}
                  className="rounded-md bg-foreground/90 p-2 text-background backdrop-blur"
                  aria-label="Alternar orientação"
                >
                  {vertical ? <RectangleVertical className="h-4 w-4" /> : <RectangleHorizontal className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    showControlsTemporarily();
                    setRotation((r) => (r + 90) % 360);
                  }}
                  className="rounded-md bg-foreground/90 p-2 text-background backdrop-blur"
                  aria-label="Girar"
                >
                  <RotateCw className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    openGate();
                  }}
                  className="rounded-md bg-foreground/90 px-3 py-1.5 text-xs font-medium text-background backdrop-blur"
                >
                  <Lock className="mr-1 inline h-4 w-4" />
                  PAINEL DE CONTROLE
                </button>
              </div>
            </div>
          </div>
        )}
      </section>

      {gateOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <form onSubmit={submitGate} className="w-full max-w-sm rounded-xl bg-card p-6 shadow-2xl">
            <h2 className="text-lg font-semibold">Acesso ao painel</h2>
            <p className="mt-1 text-sm text-muted-foreground">Informe a senha para continuar.</p>
            <input
              autoFocus
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Senha"
              className="mt-5 w-full rounded-md border border-border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring"
            />
            {gateError && <p className="mt-2 text-sm text-destructive">{gateError}</p>}
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setGateOpen(false)} className="rounded-md border border-border px-4 py-2 text-sm">
                Cancelar
              </button>
              <button
                type="submit"
                disabled={gateLoading}
                className="rounded-md bg-foreground px-4 py-2 text-sm font-medium text-background disabled:opacity-60"
              >
                {gateLoading ? "Validando..." : "ENTRAR"}
              </button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
}
