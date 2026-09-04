import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Clock, FileText, Film } from "lucide-react";
import { brasiliaDate, brasiliaTime } from "@/lib/schedule";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  extractYouTubeId,
  loadVideos,
  saveVideos,
  type VideoItem,
} from "@/lib/videos";
import {
  DEFAULT_MEDIA_DURATION,
  MAX_MEDIA_SIZE,
  MAX_VIDEO_SIZE,
  maxSizeFor,
  formatSize,
  isAcceptedMedia,
  loadMedia,
  saveMedia,
  putMediaBlob,
  deleteMediaBlob,
  getMediaUrl,
  type MediaItem,
} from "@/lib/media";



export const Route = createFileRoute("/admin")({
  head: () => ({
    meta: [
      { title: "Painel Administrativo | Banner de Vídeos" },
      {
        name: "description",
        content: "Cadastre e gerencie os links de vídeos do YouTube exibidos no banner.",
      },
      { property: "og:title", content: "Painel Administrativo | Banner de Vídeos" },
      {
        property: "og:description",
        content: "Gerencie os vídeos exibidos aleatoriamente no banner full screen.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Admin,
});

function BrasiliaClock() {
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    setNow(new Date());
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <div className="flex shrink-0 items-center gap-2 rounded-md border border-border bg-card px-3 py-2">
      <Clock className="h-4 w-4 text-muted-foreground" />
      <div className="leading-tight">
        <p className="text-sm font-semibold tabular-nums text-card-foreground">
          {now ? brasiliaTime(now) : "--:--:--"}
        </p>
        <p className="text-[11px] text-muted-foreground">
          {now ? `Brasília · ${brasiliaDate(now)}` : "Horário de Brasília"}
        </p>
      </div>
    </div>
  );
}

function Admin() {
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [media, setMedia] = useState<MediaItem[]>([]);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [mediaDuration, setMediaDuration] = useState(String(DEFAULT_MEDIA_DURATION));
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [previews, setPreviews] = useState<Record<string, string>>({});


  useEffect(() => {
    setVideos(loadVideos());
    setMedia(loadMedia());
  }, []);

  useEffect(() => {
    let cancelled = false;
    const created: string[] = [];
    (async () => {
      const entries: Record<string, string> = {};
      for (const m of media) {
        if (m.type !== "image") continue;
        const url = await getMediaUrl(m);
        if (url) {
          entries[m.id] = url;
          if (url.startsWith("blob:")) created.push(url);
        }
      }
      if (!cancelled) setPreviews(entries);
    })();
    return () => {
      cancelled = true;
      created.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [media]);

  function updateMedia(next: MediaItem[]) {
    setMedia(next);
    try {
      saveMedia(next);
    } catch {
      setMediaError("Não foi possível salvar: arquivo grande demais para o navegador.");
    }
  }

  async function onFiles(files: FileList | null) {
    if (!files?.length) return;
    const parsedDuration = Number(mediaDuration);
    const seconds =
      Number.isFinite(parsedDuration) && parsedDuration > 0
        ? Math.min(Math.round(parsedDuration), 3600)
        : DEFAULT_MEDIA_DURATION;
    const accepted: MediaItem[] = [];
    let err: string | null = null;
    for (const file of Array.from(files)) {
      const type = isAcceptedMedia(file);
      if (!type) {
        err = "Apenas imagens (JPG, PNG, WEBP…), PDFs e vídeos são aceitos.";
        continue;
      }
      const limit = maxSizeFor(type);
      if (file.size > limit) {
        err = `"${file.name}" excede o limite de ${formatSize(limit)}.`;
        continue;
      }
      const id = crypto.randomUUID();
      // Guarda o arquivo original (sem compressão) no IndexedDB
      await putMediaBlob(id, file);
      accepted.push({
        id,
        name: file.name,
        type,
        size: file.size,
        duration: seconds,
        blobKey: id,
        ...(file.type ? { mimeType: file.type } : {}),
      });
    }

    setMediaError(err);
    if (accepted.length) updateMedia([...media, ...accepted]);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }


  function update(next: VideoItem[]) {
    setVideos(next);
    saveVideos(next);
  }

  function add(e: React.FormEvent) {
    e.preventDefault();
    const youtubeId = extractYouTubeId(url);
    if (!youtubeId) {
      setError("Link do YouTube inválido.");
      return;
    }
    if (videos.some((v) => v.youtubeId === youtubeId)) {
      setError("Esse vídeo já foi adicionado.");
      return;
    }
    setError(null);
    update([...videos, { id: crypto.randomUUID(), url: url.trim(), youtubeId }]);
    setUrl("");
  }

  return (
    <main className="min-h-screen bg-background px-4 py-12">
      <div className="mx-auto max-w-2xl">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Painel administrativo
          </h1>
          <div className="flex items-center gap-3">
            <BrasiliaClock />
            <Link
              to="/"
              reloadDocument
              className="inline-flex shrink-0 items-center justify-center rounded-md bg-foreground px-4 py-2 text-sm font-medium text-background transition-opacity hover:opacity-90"
            >
              Ver site
            </Link>
          </div>
        </div>
        <p className="mt-2 text-sm text-muted-foreground">
          Adicione links de vídeos do YouTube e arquivos. Use o campo de horário ao
          lado de cada item para agendar a partir de que horário de Brasília ele
          passa a ser exibido.
        </p>

        <form onSubmit={add} className="mt-8 flex flex-col gap-3 sm:flex-row">
          <Input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://www.youtube.com/watch?v=..."
            aria-label="Link do vídeo no YouTube"
          />
          <Button type="submit">Adicionar</Button>
        </form>
        {error && <p className="mt-2 text-sm text-destructive">{error}</p>}

        <ul className="mt-8 space-y-3">
          {videos.map((v) => (
            <li
              key={v.id}
              className="flex items-center gap-3 rounded-lg border border-border bg-card p-3"
            >
              <img
                src={`https://img.youtube.com/vi/${v.youtubeId}/mqdefault.jpg`}
                alt={`Miniatura do vídeo ${v.youtubeId}`}
                loading="lazy"
                className="h-12 w-20 rounded object-cover"
              />
              <span className="flex-1 truncate text-sm text-card-foreground">
                {v.url}
              </span>
              <div className="flex shrink-0 flex-col gap-1">
                <span className="text-[11px] text-muted-foreground">Exibir a partir de</span>
                <Input
                  type="time"
                  aria-label={`Horário de exibição de ${v.url}`}
                  value={v.startAt ?? ""}
                  onChange={(e) =>
                    update(
                      videos.map((i) =>
                        i.id === v.id ? { ...i, startAt: e.target.value } : i,
                      ),
                    )
                  }
                  className="h-8 w-28"
                />
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Switch
                  checked={v.enabled !== false}
                  aria-label={`Ativar exibição de ${v.url}`}
                  onCheckedChange={(checked) =>
                    update(
                      videos.map((i) =>
                        i.id === v.id ? { ...i, enabled: checked } : i,
                      ),
                    )
                  }
                />
                <span
                  className={`w-14 text-xs font-medium ${v.enabled !== false ? "text-foreground" : "text-muted-foreground"}`}
                >
                  {v.enabled !== false ? "Ativo" : "Oculto"}
                </span>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => update(videos.filter((i) => i.id !== v.id))}
              >
                Remover
              </Button>
            </li>
          ))}
          {videos.length === 0 && (
            <li className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
              Nenhum vídeo cadastrado ainda.
            </li>
          )}
        </ul>

        <section className="mt-12">
          <h2 className="text-lg font-semibold tracking-tight text-foreground">
            Imagens, PDFs e vídeos
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Campo exclusivo para arquivos: envie imagens (JPG, PNG, WEBP, GIF) e
            documentos PDF de até {formatSize(MAX_MEDIA_SIZE)}, ou vídeos de qualquer
            extensão (MP4, MOV, AVI, MKV, WEBM…) de até {formatSize(MAX_VIDEO_SIZE)} cada,
            mantidos na resolução original (sem compressão).
          </p>

          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-stretch">
            <label
              htmlFor="media-upload"
              className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border bg-card p-8 text-center transition-colors hover:bg-accent"
            >
              <FileText className="h-6 w-6 text-muted-foreground" />
              <span className="text-sm font-medium text-card-foreground">
                Selecionar imagens, PDFs ou vídeos
              </span>
              <span className="text-xs text-muted-foreground">
                Vídeos até {formatSize(MAX_VIDEO_SIZE)} · imagens e PDFs até{" "}
                {formatSize(MAX_MEDIA_SIZE)}
              </span>
            </label>

            <div className="flex flex-col justify-center gap-2 rounded-lg border border-border bg-card p-4 sm:w-56">
              <label
                htmlFor="media-duration"
                className="text-sm font-medium text-card-foreground"
              >
                Tempo de exibição
              </label>
              <div className="flex items-center gap-2">
                <Input
                  id="media-duration"
                  type="number"
                  min={1}
                  max={3600}
                  value={mediaDuration}
                  onChange={(e) => setMediaDuration(e.target.value)}
                />
                <span className="text-sm text-muted-foreground">seg</span>
              </div>
              <span className="text-xs text-muted-foreground">
                Aplicado aos arquivos enviados em seguida.
              </span>
            </div>
            <input
              id="media-upload"
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/*,video/*,application/pdf,.pdf,.mp4,.mov,.m4v,.webm,.ogv,.avi,.wmv,.flv,.mkv,.mpeg,.mpg,.3gp,.3g2,.ts,.mts,.m2ts,.vob,.divx,.f4v"
              className="sr-only"
              onChange={(e) => onFiles(e.target.files)}
            />
          </div>
          {mediaError && <p className="mt-2 text-sm text-destructive">{mediaError}</p>}

          <ul className="mt-6 space-y-3">
            {media.map((m) => (
              <li
                key={m.id}
                className="flex items-center gap-3 rounded-lg border border-border bg-card p-3"
              >
                {m.type === "image" ? (
                  <img
                    src={previews[m.id] ?? m.dataUrl}
                    alt={m.name}
                    loading="lazy"
                    className="h-12 w-20 rounded object-cover"
                  />
                ) : (
                  <span className="flex h-12 w-20 items-center justify-center rounded bg-muted">
                    {m.type === "video" ? (
                      <Film className="h-5 w-5 text-muted-foreground" />
                    ) : (
                      <FileText className="h-5 w-5 text-muted-foreground" />
                    )}
                  </span>
                )}
                <span className="flex-1 truncate text-sm text-card-foreground">
                  {m.name}
                  <span className="ml-2 text-xs text-muted-foreground">
                    {m.type === "pdf" ? "PDF" : m.type === "video" ? "Vídeo" : "Imagem"} ·{" "}
                    {formatSize(m.size)}
                  </span>
                </span>

                <div className="flex shrink-0 flex-col gap-1">
                  <span className="text-[11px] text-muted-foreground">Exibir a partir de</span>
                  <Input
                    type="time"
                    aria-label={`Horário de exibição de ${m.name}`}
                    value={m.startAt ?? ""}
                    onChange={(e) =>
                      updateMedia(
                        media.map((i) =>
                          i.id === m.id ? { ...i, startAt: e.target.value } : i,
                        ),
                      )
                    }
                    className="h-8 w-28"
                  />
                </div>

                {m.type === "video" ? (
                  <span className="shrink-0 text-xs text-muted-foreground">
                    duração total
                  </span>
                ) : (
                  <div className="flex shrink-0 items-center gap-1">
                    <Input
                      type="number"
                      min={1}
                      max={3600}
                      aria-label={`Tempo de exibição de ${m.name}`}
                      value={String(m.duration ?? DEFAULT_MEDIA_DURATION)}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        updateMedia(
                          media.map((i) =>
                            i.id === m.id
                              ? {
                                  ...i,
                                  duration:
                                    Number.isFinite(v) && v > 0
                                      ? Math.min(Math.round(v), 3600)
                                      : DEFAULT_MEDIA_DURATION,
                                }
                              : i,
                          ),
                        );
                      }}
                      className="h-8 w-20"
                    />
                    <span className="text-xs text-muted-foreground">seg</span>
                  </div>
                )}

                <div className="flex shrink-0 items-center gap-2">
                  <Switch
                    checked={m.enabled !== false}
                    aria-label={`Ativar exibição de ${m.name}`}
                    onCheckedChange={(checked) =>
                      updateMedia(
                        media.map((i) =>
                          i.id === m.id ? { ...i, enabled: checked } : i,
                        ),
                      )
                    }
                  />
                  <span
                    className={`w-14 text-xs font-medium ${m.enabled !== false ? "text-foreground" : "text-muted-foreground"}`}
                  >
                    {m.enabled !== false ? "Ativo" : "Oculto"}
                  </span>
                </div>

                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    if (m.blobKey) void deleteMediaBlob(m.blobKey);
                    updateMedia(media.filter((i) => i.id !== m.id));
                  }}
                >
                  Remover
                </Button>
              </li>
            ))}
            {media.length === 0 && (
              <li className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                Nenhum arquivo enviado ainda.
              </li>
            )}
          </ul>
        </section>
      </div>
    </main>
  );
}

