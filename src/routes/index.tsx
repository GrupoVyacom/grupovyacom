import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { isScheduleActive } from "@/lib/schedule";
import { Pause, Play, RectangleHorizontal, RectangleVertical, RotateCw, SkipForward, Link2, Lock } from "lucide-react";
import whatsappQr from "@/assets/whatsapp_qr.png";
import { embedUrl, loadVideos, type VideoItem } from "@/lib/videos";
import { unlockSite } from "@/lib/gate.functions";

import { DEFAULT_MEDIA_DURATION, getMediaUrl, loadMedia, type MediaItem } from "@/lib/media";
import logoAsset from "@/assets/grupo_vyacom.png.asset.json";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Banner de Vídeos em Tela Cheia" },
      {
        name: "description",
        content:
          "Banner full screen que exibe sequencialmente vídeos do YouTube, imagens e PDFs cadastrados no painel administrativo.",
      },
      { property: "og:title", content: "Banner de Vídeos em Tela Cheia" },
      {
        property: "og:description",
        content: "Exibição sequencial de vídeos, imagens e PDFs em formato full screen.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});



type Slide =
  | { kind: "video"; id: string; video: VideoItem }
  | { kind: "media"; id: string; media: MediaItem };

function formatTime(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const total = Math.floor(seconds);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function Index() {
  const [allSlides, setAllSlides] = useState<Slide[]>([]);
  const [tick, setTick] = useState(() => Date.now());
  const [index, setIndex] = useState(0);
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(true);
  const [vertical, setVertical] = useState(false);
  const [rotation, setRotation] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [controlsVisible, setControlsVisible] = useState(true);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const controlsTimerRef = useRef<number | null>(null);

  const advancedRef = useRef(false);
  const [mediaUrls, setMediaUrls] = useState<Record<string, string>>({});

  const showControlsTemporarily = useCallback(() => {
    setControlsVisible(true);
    if (controlsTimerRef.current) window.clearTimeout(controlsTimerRef.current);
    controlsTimerRef.current = window.setTimeout(() => {
      setControlsVisible(false);
    }, 10000);
  }, []);

  useEffect(() => {
    const videos = loadVideos().filter((v) => v.enabled !== false);
    const media = loadMedia().filter((m) => m.enabled !== false);
    const list: Slide[] = [
      ...videos.map((v) => ({ kind: "video" as const, id: v.id, video: v })),
      ...media.map((m) => ({ kind: "media" as const, id: m.id, media: m })),
    ];
    setAllSlides(list);
    setIndex(0);
    setReady(true);
  }, []);

  // Reavalia os agendamentos (horário de Brasília) a cada 15 segundos
  useEffect(() => {
    const id = window.setInterval(() => setTick(Date.now()), 15000);
    return () => window.clearInterval(id);
  }, []);

  const slides = useMemo(
    () =>
      allSlides.filter((s) =>
        isScheduleActive(
          s.kind === "video" ? s.video.startAt : s.media.startAt,
          new Date(tick),
        ),
      ),
    [allSlides, tick],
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
      created.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [slides]);

  const slide = slides[index] ?? null;
  const videoCount = slides.filter((s) => s.kind === "video").length;

  useEffect(() => {
    showControlsTemporarily();
    return () => {
      if (controlsTimerRef.current) window.clearTimeout(controlsTimerRef.current);
    };
  }, [slide, showControlsTemporarily]);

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
    if (slides.length < 2) return;
    setIndex((i) => {
      let r = i;
      while (r === i) r = Math.floor(Math.random() * slides.length);
      return r;
    });
    setPlaying(true);
  }, [slides.length]);

  // Vídeo: progresso e avanço automático
  useEffect(() => {
    if (!slide || slide.kind !== "video") return;
    setCurrentTime(0);
    setDuration(0);
    advancedRef.current = false;

    const onMessage = (e: MessageEvent) => {
      if (typeof e.data !== "string") return;
      if (!e.origin.includes("youtube.com")) return;
      try {
        const data = JSON.parse(e.data);
        const info = data?.info;
        if (!info) return;
        if (typeof info.currentTime === "number") setCurrentTime(info.currentTime);
        if (typeof info.duration === "number" && info.duration > 0)
          setDuration(info.duration);
        if (typeof info.playerState === "number") {
          setPlaying(info.playerState === 1);
        }
        const ended =
          info.playerState === 0 ||
          (typeof info.duration === "number" &&
            info.duration > 0 &&
            typeof info.currentTime === "number" &&
            info.currentTime >= info.duration - 0.4);
        if (ended && !advancedRef.current) {
          advancedRef.current = true;
          next();
        }
      } catch {
        /* ignore */
      }
    };

    window.addEventListener("message", onMessage);
    const interval = window.setInterval(() => {
      iframeRef.current?.contentWindow?.postMessage(
        JSON.stringify({ event: "listening", id: slide.id }),
        "*",
      );
    }, 500);

    return () => {
      window.removeEventListener("message", onMessage);
      window.clearInterval(interval);
    };
  }, [slide, next]);

  // Imagem/PDF: temporizador
  useEffect(() => {
    if (!slide || slide.kind !== "media" || slide.media.type === "video") return;
    setCurrentTime(0);
    const total = slide.media.duration ?? DEFAULT_MEDIA_DURATION;
    setDuration(total);
    if (!playing) return;
    const interval = window.setInterval(() => {
      setCurrentTime((t) => {
        if (t + 0.25 >= total) {
          next();
          return 0;
        }
        return t + 0.25;
      });
    }, 250);
    return () => window.clearInterval(interval);
  }, [slide, playing, next]);

  // Vídeo local: reseta o progresso ao trocar de slide
  useEffect(() => {
    if (!slide || slide.kind !== "media" || slide.media.type !== "video") return;
    setCurrentTime(0);
    setDuration(0);
    setPlaying(true);
  }, [slide]);

  // Vídeo local: aplica play/pause
  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (playing) void el.play().catch(() => undefined);
    else el.pause();
  }, [playing, slide]);

  const togglePlay = () => {
    setControlsVisible(true);
    if (slide?.kind === "video") command(playing ? "pauseVideo" : "playVideo");
    setPlaying((p) => !p);
  };

  const seek = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!duration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.min(Math.max((e.clientX - rect.left) / rect.width, 0), 1);
    const time = ratio * duration;
    if (slide?.kind === "video") command("seekTo", [time, true]);
    if (videoRef.current) videoRef.current.currentTime = time;
    setCurrentTime(time);
  };


  const swapped = rotation % 180 !== 0;
  const boxW = swapped ? "100vh" : "100vw";
  const boxH = swapped ? "100vw" : "100vh";

  const rotate = () => {
    setRotation((r) => (r + 90) % 360);
  };

  return (
    <main className="min-h-screen bg-background">
      <h1 className="sr-only">Banner de vídeos em tela cheia</h1>
      <section
        className="relative h-screen w-full overflow-hidden bg-background"
        onMouseMove={showControlsTemporarily}
        onClick={showControlsTemporarily}
      >
        {slide ? (
          <>
            <div
              style={{
                width: swapped ? "100vh" : "100vw",
                height: swapped ? "100vw" : "100vh",
                transform: `translate(-50%, -50%) rotate(${rotation}deg)`,
              }}
              className="absolute left-1/2 top-1/2 overflow-hidden"
            >
              {slide.kind === "video" ? (
                <iframe
                  key={slide.id}
                  ref={iframeRef}
                  title="Vídeo em destaque"
                  src={embedUrl(slide.video.youtubeId, videoCount < 2 && slides.length < 2)}
                  allow="autoplay; encrypted-media; picture-in-picture"
                  allowFullScreen
                  style={{
                    width: `max(${boxW}, calc(${boxH} * ${vertical ? "9 / 16" : "16 / 9"}))`,
                    height: `max(${boxH}, calc(${boxW} * ${vertical ? "16 / 9" : "9 / 16"}))`,
                    transform: "translate(-50%, -50%)",
                  }}
                  className="pointer-events-none absolute left-1/2 top-1/2 border-0"
                />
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
                  onEnded={next}
                  className="absolute inset-0 h-full w-full object-cover"
                />
              ) : slide.media.type === "image" ? (
                <img
                  key={slide.id}
                  src={mediaUrls[slide.media.id] ?? slide.media.dataUrl}
                  alt={slide.media.name}
                  decoding="sync"
                  loading="eager"
                  style={{ imageRendering: "auto" }}
                  className="absolute inset-0 h-full w-full object-cover"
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
              onClick={(e) => {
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
                <img
                  src={logoAsset.url}
                  alt="Grupo Vyacom"
                  className="max-h-[35vh] w-auto max-w-full object-contain"
                />
              </div>
              <div className="flex max-w-md flex-col items-center gap-1">
                <p className="text-lg font-medium text-foreground">
                  Fred Moreira, Diretor de Projetos
                </p>
                <p className="text-sm font-medium text-foreground/80">
                  (71) 98827-2675
                </p>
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
                  <img
                    src={whatsappQr}
                    alt="QR Code WhatsApp"
                    className="h-32 w-32 rounded-md object-contain"
                  />
                </a>
                <button
                  type="button"
                  onClick={() => setGateOpen(true)}
                  className="mt-6 inline-flex items-center justify-center rounded-md bg-foreground px-4 py-2 text-sm font-medium text-background transition-opacity hover:opacity-90"
                >
                  ABRIR PAINEL
                </button>
              </div>
            </div>
          )
        )}

        {slide && (
          <div
            className={`absolute inset-x-0 bottom-0 z-20 px-4 pb-4 transition-opacity duration-300 ${controlsVisible ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0"}`}
          >
            <div className="mb-3 flex items-center gap-3">
              <span className="w-12 text-right text-xs font-medium text-background/90 tabular-nums drop-shadow">
                {formatTime(currentTime)}
              </span>
              <div
                onClick={(e) => {
                  setControlsVisible(true);
                  seek(e);
                }}
                role="progressbar"
                aria-label="Progresso do conteúdo"
                aria-valuemin={0}
                aria-valuemax={Math.round(duration)}
                aria-valuenow={Math.round(currentTime)}
                className="group h-2 flex-1 cursor-pointer overflow-hidden rounded-full bg-foreground/25 backdrop-blur"
              >
                <div
                  className="h-full rounded-full bg-background transition-[width] duration-200"
                  style={{
                    width: duration ? `${Math.min((currentTime / duration) * 100, 100)}%` : "0%",
                  }}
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
                  onClick={togglePlay}
                  aria-label={playing ? "Pausar" : "Reproduzir"}
                  className="inline-flex items-center gap-2 rounded-md bg-foreground/90 px-3 py-1.5 text-xs font-medium text-background backdrop-blur transition-opacity hover:opacity-90"
                >
                  {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                  {playing ? "Pausar" : "Reproduzir"}
                </button>
                <button
                  type="button"
                  onClick={next}
                  disabled={slides.length < 2}
                  aria-label="Próximo"
                  className="inline-flex items-center gap-2 rounded-md bg-foreground/90 px-3 py-1.5 text-xs font-medium text-background backdrop-blur transition-opacity hover:opacity-90 disabled:opacity-40"
                >
                  <SkipForward className="h-4 w-4" />
                  Próximo
                </button>
                <button
                  type="button"
                  onClick={() => setVertical((v) => !v)}
                  aria-pressed={vertical}
                  aria-label={vertical ? "Visualizar na horizontal" : "Visualizar na vertical"}
                  className="inline-flex items-center gap-2 rounded-md bg-foreground/90 px-3 py-1.5 text-xs font-medium text-background backdrop-blur transition-opacity hover:opacity-90"
                >
                  {vertical ? (
                    <RectangleHorizontal className="h-4 w-4" />
                  ) : (
                    <RectangleVertical className="h-4 w-4" />
                  )}
                  {vertical ? "Horizontal" : "Vertical"}
                </button>
                <button
                  type="button"
                  onClick={rotate}
                  aria-label="Girar"
                  className="inline-flex items-center gap-2 rounded-md bg-foreground/90 px-3 py-1.5 text-xs font-medium text-background backdrop-blur transition-opacity hover:opacity-90"
                >
                  <RotateCw className="h-4 w-4" />
                  Girar
                </button>
              </div>
              <Link
                to="/admin"
                className="rounded-md bg-foreground/90 px-3 py-1.5 text-xs font-medium text-background backdrop-blur transition-opacity hover:opacity-90"
              >
                ABRIR PAINEL
              </Link>
            </div>
          </div>
        )}
      </section>
    </main>
  );
}
