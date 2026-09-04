import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Lock, Pause, Play, RectangleHorizontal, RectangleVertical, RotateCw, SkipForward, Link2 } from "lucide-react";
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
        content: "Banner full screen que exibe sequencialmente vídeos do YouTube, imagens e PDFs cadastrados no painel administrativo.",
      },
      { property: "og:title", content: "Banner de Vídeos em Tela Cheia" },
      { property: "og:description", content: "Exibição sequencial de vídeos, imagens e PDFs em formato full screen." },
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
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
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
    if (controlsTimerRef.current) window.clearTimeout(controlsTimerRef.current);
    controlsTimerRef.current = window.setTimeout(() => setControlsVisible(false), 10000);
  }, []);

  useEffect(() => {
    const videos = loadVideos().filter((v) => v.enabled !== false);
    const media = loadMedia().filter((m) => m.enabled !== false);
    setAllSlides([
      ...videos.map((v) => ({ kind: "video" as const, id: v.id, video: v })),
      ...media.map((m) => ({ kind: "media" as const, id: m.id, media: m })),
    ]);
    setIndex(0);
    setReady(true);
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => setTick(Date.now()), 15000);
    return () => window.clearInterval(id);
  }, []);

  const slides = useMemo(
    () => allSlides.filter((s) => {
      const startAt = s.kind === "video" ? s.video.startAt : s.media.startAt;
      if (!startAt) return true;
      const now = new Date(tick).toLocaleString("en-US", { timeZone: "America/Sao_Paulo" });
      const current = new Date(now);
      const [hours, minutes] = startAt.split(":").map(Number);
      return current.getHours() > hours || (current.getHours() === hours && current.getMinutes() >= minutes);
    }),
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
      created.forEach((url) => URL.revokeObjectURL(url));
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

  const command = useCallback((func: "playVideo" | "pauseVideo" | "seekTo", args: unknown[] = []) => {
    iframeRef.current?.contentWindow?.postMessage(JSON.stringify({ event: "command", func, args }), "*");
  }, []);

  const next = useCallback(() => {
    if (slides.length < 2) return;
    setIndex((current) => {
      let nextIndex = current;
      while (nextIndex === current) nextIndex = Math.floor(Math.random() * slides.length);
      return nextIndex;
    });
    setPlaying(true);
  }, [slides.length]);

  useEffect(() => {
    if (!slide || slide.kind !== "video") return;
    setCurrentTime(0);
    setDuration(0);
    advancedRef.current = false;
    const onMessage = (event: MessageEvent) => {
      if (typeof event.data !== "string" || !event.origin.includes("youtube.com")) return;
      try {
        const info = JSON.parse(event.data)?.info;
        if (!info) return;
        if (typeof info.currentTime === "number") setCurrentTime(info.currentTime);
        if (typeof info.duration === "number" && info.duration > 0) setDuration(info.duration);
        if (typeof info.playerState === "number") setPlaying(info.playerState === 1);
        const ended = info.playerState === 0 || (info.duration > 0 && info.currentTime >= info.duration - 0.4);
        if (ended && !advancedRef.current) {
          advancedRef.current = true;
          next();
        }
      } catch {
        // Ignora mensagens que não sejam do player.
      }
    };
    window.addEventListener("message", onMessage);
    const interval = window.setInterval(() => {
      iframeRef.current?.contentWindow?.postMessage(JSON.stringify({ event: "listening", id: slide.id }), "*");
    }, 500);
    return () => {
      window.removeEventListener("message", onMessage);
      window.clearInterval(interval);
    };
  }, [slide, next]);

  useEffect(() => {
    if (!slide || slide.kind !== "media" || slide.media.type === "video") return;
    setCurrentTime(0);
    const total = slide.media.duration ?? DEFAULT_MEDIA_DURATION;
    setDuration(total);
    if (!playing) return;
    const interval = window.setInterval(() => {
      setCurrentTime((current) => {
        if (current + 0.25 >= total) {
          next();
          return 0;
        }
        return current + 0.25;
      });
    }, 250);
    return () => window.clearInterval(interval);
  }, [slide, playing, next]);

  useEffect(() => {
    if (!slide || slide.kind !== "media" || slide.media.type !== "video") return;
    setCurrentTime(0);
    setDuration(0);
    setPlaying(true);
  }, [slide]);

  useEffect(() => {
    const element = videoRef.current;
    if (!element) return;
    if (playing) void element.play().catch(() => undefined);
    else element.pause();
  }, [playing, slide]);

  const togglePlay = () => {
    setControlsVisible(true);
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
      window.location.href = "/admin";
    } catch {
      setGateError("Não foi possível validar a senha. Tente novamente.");
    } finally {
      setGateLoading(false);
    }
  }

  const swapped = rotation % 180 !== 0;
  const boxW = swapped ? "100vh" : "100vw";
  const boxH = swapped ? "100vw" : "100vh";

  return (
    <main className="min-h-screen bg-background">
      <h1 className="sr-only">Banner de vídeos em tela cheia</h1>
      <section className="relative h-screen w-full overflow-hidden bg-background" onMouseMove={showControlsTemporarily} onClick={showControlsTemporarily}>
        {slide ? (
          <>
            <div style={{ width: swapped ? "100vh" : "100vw", height: swapped ? "100vw" : "100vh", transform: `translate(-50%, -50%) rotate(${rotation}deg)` }} className="absolute left-1/2 top-1/2 overflow-hidden">
              {slide.kind === "video" ? (
                <iframe key={slide.id} ref={iframeRef} title="Vídeo em destaque" src={embedUrl(slide.video.youtubeId, videoCount < 2 && slides.length < 2)} allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen style={{ width: `max(${boxW}, calc(${boxH} * ${vertical ? "9 / 16" : "16 / 9"}))`, height: `max(${boxH}, calc(${boxW} * ${vertical ? "16 / 9" : "9 / 16"}))`, transform: "translate(-50%, -50%)" }} className="pointer-events-none absolute left-1/2 top-1/2 border-0" />
              ) : slide.media.type === "video" ? (
                <video key={slide.id} ref={videoRef} src={mediaUrls[slide.media.id] ?? slide.media.dataUrl} autoPlay muted playsInline loop={slides.length < 2} onLoadedMetadata={(event) => setDuration(event.currentTarget.duration || 0)} onTimeUpdate={(event) => setCurrentTime(event.currentTarget.currentTime)} onEnded={next} className="absolute inset-0 h-full w-full object-cover" />
              ) : slide.media.type === "image" ? (
                <img key={slide.id} src={mediaUrls[slide.media.id] ?? slide.media.dataUrl} alt={slide.media.name} decoding="sync" loading="eager" className="absolute inset-0 h-full w-full object-cover" />
              ) : (
                <iframe key={slide.id} title={slide.media.name} src={mediaUrls[slide.media.id] ?? slide.media.dataUrl} className="absolute inset-0 h-full w-full border-0" />
              )}
            </div>
            <div onClick={(event) => { event.stopPropagation(); showControlsTemporarily(); togglePlay(); }} aria-hidden="true" className="absolute inset-0 z-10 cursor-pointer" />
          </>
        ) : (
          ready && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-6 px-6 text-center">
              <div className="rounded-xl bg-background p-6 shadow-lg"><img src={logoAsset.url} alt="Grupo Vyacom" className="max-h-[35vh] w-auto max-w-full object-contain" /></div>
              <div className="flex max-w-md flex-col items-center gap-1">
                <p className="text-lg font-medium text-foreground">Fred Moreira, Diretor de Projetos</p>
                <p className="text-sm font-medium text-foreground/80">(71) 98827-2675</p>
                <a href="https://wa.me/+5571988272675" target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex items-center justify-center gap-2 rounded-md bg-[#25D366] px-4 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90"><Link2 className="h-4 w-4" />WhatsApp</a>
                <a href="https://wa.me/+5571988272675" target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex"><img src={whatsappQr} alt="QR Code WhatsApp" className="h-32 w-32 rounded-md object-contain" /></a>
                <button type="button" onClick={(event) => { event.stopPropagation(); setGateOpen(true); setPassword(""); setGateError(null); }} className="mt-6 inline-flex items-center justify-center gap-2 rounded-md bg-foreground px-4 py-2 text-sm font-medium text-background transition-opacity hover:opacity-90"><Lock className="h-4 w-4" />ABRIR PAINEL</button>
              </div>
            </div>
          )
        )}

        {slide && (
          <div className={`absolute inset-x-0 bottom-0 z-20 px-4 pb-4 transition-opacity duration-300 ${controlsVisible ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0"}`}>
            <div className="mb-3 flex items-center gap-3">
              <span className="w-12 text-right text-xs font-medium text-background/90 tabular-nums drop-shadow">{formatTime(currentTime)}</span>
              <div onClick={(event) => { event.stopPropagation(); setControlsVisible(true); seek(event); }} role="progressbar" aria-label="Progresso do conteúdo" aria-valuemin={0} aria-valuemax={Math.round(duration)} aria-valuenow={Math.round(currentTime)} className="group h-2 flex-1 cursor-pointer overflow-hidden rounded-full bg-foreground/25 backdrop-blur"><div className="h-full rounded-full bg-background transition-[width] duration-200" style={{ width: duration ? `${Math.min((currentTime / duration) * 100, 100)}%` : "0%" }} /></div>
              <span className="w-12 text-xs font-medium text-background/90 tabular-nums drop-shadow">{formatTime(duration)}</span>
            </div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <button type="button" onClick={(event) => { event.stopPropagation(); togglePlay(); }} aria-label={playing ? "Pausar" : "Reproduzir"} className="inline-flex items-center gap-2 rounded-md bg-foreground/90 px-3 py-1.5 text-xs font-medium text-background backdrop-blur transition-opacity hover:opacity-90">{playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}{playing ? "Pausar" : "Reproduzir"}</button>
                <button type="button" onClick={(event) => { event.stopPropagation(); next(); }} disabled={slides.length < 2} aria-label="Próximo" className="inline-flex items-center gap-2 rounded-md bg-foreground/90 px-3 py-1.5 text-xs font-medium text-background backdrop-blur transition-opacity hover:opacity-90 disabled:opacity-40"><SkipForward className="h-4 w-4" />Próximo</button>
                <button type="button" onClick={(event) => { event.stopPropagation(); setVertical((value) => !value); }} aria-pressed={vertical} className="inline-flex items-center gap-2 rounded-md bg-foreground/90 px-3 py-1.5 text-xs font-medium text-background backdrop-blur transition-opacity hover:opacity-90">{vertical ? <RectangleHorizontal className="h-4 w-4" /> : <RectangleVertical className="h-4 w-4" />}{vertical ? "Horizontal" : "Vertical"}</button>
                <button type="button" onClick={(event) => { event.stopPropagation(); setRotation((value) => (value + 90) % 360); }} aria-label="Girar" className="inline-flex items-center gap-2 rounded-md bg-foreground/90 px-3 py-1.5 text-xs font-medium text-background backdrop-blur transition-opacity hover:opacity-90"><RotateCw className="h-4 w-4" />Girar</button>
              </div>
              <button type="button" onClick={(event) => { event.stopPropagation(); setGateOpen(true); setPassword(""); setGateError(null); }} className="rounded-md bg-foreground/90 px-3 py-1.5 text-xs font-medium text-background backdrop-blur transition-opacity hover:opacity-90">ABRIR PAINEL</button>
            </div>
          </div>
        )}
      </section>

      {gateOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="presentation" onMouseDown={() => { if (!gateLoading) setGateOpen(false); }}>
          <div role="dialog" aria-modal="true" aria-labelledby="gate-title" className="w-full max-w-sm rounded-xl border border-border bg-background p-6 shadow-2xl" onMouseDown={(event) => event.stopPropagation()}>
            <div className="flex items-center gap-3"><div className="flex h-10 w-10 items-center justify-center rounded-full bg-muted"><Lock className="h-5 w-5 text-foreground" /></div><div><h2 id="gate-title" className="text-lg font-semibold text-foreground">Acesso ao painel</h2><p className="text-sm text-muted-foreground">Digite a senha para continuar.</p></div></div>
            <form onSubmit={submitGate} className="mt-6 space-y-4">
              <input autoFocus type="password" value={password} onChange={(event) => { setPassword(event.target.value); setGateError(null); }} placeholder="Senha" aria-label="Senha do painel" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground outline-none ring-offset-background placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring" />
              {gateError && <p className="text-sm text-destructive" role="alert">{gateError}</p>}
              <div className="flex justify-end gap-2">
                <button type="button" disabled={gateLoading} onClick={() => setGateOpen(false)} className="rounded-md border border-border px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent disabled:opacity-50">Cancelar</button>
                <button type="submit" disabled={gateLoading || !password} className="rounded-md bg-foreground px-4 py-2 text-sm font-medium text-background transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50">{gateLoading ? "Validando..." : "ENTRAR"}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
