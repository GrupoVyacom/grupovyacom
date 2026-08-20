import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Pause, Play, RectangleHorizontal, RectangleVertical, RotateCw, SkipForward } from "lucide-react";
import { embedUrl, loadVideos, type VideoItem } from "@/lib/videos";
import logoAsset from "@/assets/grupo_vyacom.png.asset.json";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Banner de Vídeos em Tela Cheia" },
      {
        name: "description",
        content:
          "Banner full screen que exibe sequencialmente vídeos do YouTube cadastrados no painel administrativo.",
      },
      { property: "og:title", content: "Banner de Vídeos em Tela Cheia" },
      {
        property: "og:description",
        content: "Exibição sequencial de vídeos do YouTube em formato full screen.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function formatTime(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const total = Math.floor(seconds);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function Index() {

  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [index, setIndex] = useState(0);
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(true);
  const [vertical, setVertical] = useState(false);
  const [rotation, setRotation] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const advancedRef = useRef(false);


  useEffect(() => {
    const list = loadVideos();
    setVideos(list);
    setIndex(list.length ? Math.floor(Math.random() * list.length) : 0);
    setReady(true);
  }, []);

  const video = videos[index] ?? null;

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
    if (videos.length < 2) return;
    setIndex((i) => (i + 1) % videos.length);
    setPlaying(true);
  }, [videos.length]);

  useEffect(() => {
    if (!video) return;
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
        JSON.stringify({ event: "listening", id: video.id }),
        "*",
      );
    }, 500);

    return () => {
      window.removeEventListener("message", onMessage);
      window.clearInterval(interval);
    };
  }, [video, next]);

  const togglePlay = () => {
    command(playing ? "pauseVideo" : "playVideo");
    setPlaying((p) => !p);
  };

  const seek = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!duration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.min(Math.max((e.clientX - rect.left) / rect.width, 0), 1);
    const time = ratio * duration;
    command("seekTo", [time, true]);
    setCurrentTime(time);
  };

  const rotate = () => {
    setRotation((r) => (r + 90) % 360);
  };

  return (
    <main className="min-h-screen bg-background">
      <h1 className="sr-only">Banner de vídeos em tela cheia</h1>
      <section className="relative h-screen w-full overflow-hidden bg-background">
        {video ? (
          <>
            <iframe
              key={video.id}
              ref={iframeRef}
              title="Vídeo em destaque"
              src={embedUrl(video.youtubeId, videos.length < 2)}
              allow="autoplay; encrypted-media; picture-in-picture"
              allowFullScreen
              style={{ transform: `translate(-50%, -50%) rotate(${rotation}deg)` }}
              className={
                vertical
                  ? "pointer-events-none absolute left-1/2 top-1/2 aspect-[9/16] h-full max-h-screen w-auto max-w-full border-0"
                  : "pointer-events-none absolute left-1/2 top-1/2 h-[56.25vw] min-h-full w-[177.77vh] min-w-full border-0"
              }
            />
            <div
              onClick={togglePlay}
              aria-hidden="true"
              className="absolute inset-0 z-10 cursor-pointer"
            />
          </>
        ) : (
          ready && (
            <div className="flex h-full w-full flex-col items-center justify-center gap-6 px-6 text-center">
              <div className="rounded-xl bg-background p-6 shadow-lg">
                <img
                  src={logoAsset.url}
                  alt="Grupo Vyacom"
                  className="max-h-[40vh] w-auto max-w-full object-contain"
                />
              </div>
              <div className="max-w-md">
                <p className="text-lg font-medium text-foreground">
                  Nenhum vídeo cadastrado
                </p>
                <p className="mt-2 text-sm text-foreground/70">
                  Adicione links do YouTube no painel administrativo.
                </p>
                <Link
                  to="/admin"
                  className="mt-6 inline-flex items-center justify-center rounded-md bg-foreground px-4 py-2 text-sm font-medium text-background transition-opacity hover:opacity-90"
                >
                  Abrir painel
                </Link>
              </div>
            </div>
          )
        )}

        {video && (
          <div className="absolute bottom-14 left-4 right-4 z-20 flex items-center gap-3">
            <span className="w-12 text-right text-xs font-medium text-background/90 tabular-nums drop-shadow">
              {formatTime(currentTime)}
            </span>
            <div
              onClick={seek}
              role="progressbar"
              aria-label="Progresso do vídeo"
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
        )}

        {video && (
          <div className="absolute bottom-4 left-4 z-20 flex items-center gap-2">

            <button
              type="button"
              onClick={togglePlay}
              aria-label={playing ? "Pausar vídeo" : "Reproduzir vídeo"}
              className="inline-flex items-center gap-2 rounded-md bg-foreground/90 px-3 py-1.5 text-xs font-medium text-background backdrop-blur transition-opacity hover:opacity-90"
            >
              {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              {playing ? "Pausar" : "Reproduzir"}
            </button>
            <button
              type="button"
              onClick={next}
              disabled={videos.length < 2}
              aria-label="Próximo vídeo"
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
              aria-label="Girar vídeo"
              className="inline-flex items-center gap-2 rounded-md bg-foreground/90 px-3 py-1.5 text-xs font-medium text-background backdrop-blur transition-opacity hover:opacity-90"
            >
              <RotateCw className="h-4 w-4" />
              Girar
            </button>
          </div>
        )}

        <Link
          to="/admin"
          className="absolute bottom-4 right-4 z-20 rounded-md bg-foreground/90 px-3 py-1.5 text-xs font-medium text-background backdrop-blur transition-opacity hover:opacity-90"
        >
          Painel
        </Link>
      </section>
    </main>
  );
}
