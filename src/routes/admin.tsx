import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Clock, FileText, Film } from "lucide-react";
import { brasiliaDate, brasiliaTime } from "@/lib/schedule";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { gateStatus } from "@/lib/gate.functions";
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
  beforeLoad: async () => {
    const { unlocked } = await gateStatus();
    if (!unlocked) {
      throw redirect({ to: "/" });
    }
  },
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
  const [videos, setVideos] = useState<VideoItem[]>(() => loadVideos());
  const [media, setMedia] = useState<MediaItem[]>(() => loadMedia());
  const [videoUrl, setVideoUrl] = useState("");
  const [videoTitle, setVideoTitle] = useState("");
  const [message, setMessage] = useState("");
  const [uploadError, setUploadError] = useState("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const addVideo = () => {
    const youtubeId = extractYouTubeId(videoUrl.trim());
    if (!youtubeId) {
      setMessage("Informe um link válido do YouTube.");
      return;
    }
    const item: VideoItem = {
      id: crypto.randomUUID(),
      youtubeId,
      title: videoTitle.trim() || "Vídeo",
      enabled: true,
    };
    const next = [...videos, item];
    setVideos(next);
    saveVideos(next);
    setVideoUrl("");
    setVideoTitle("");
    setMessage("Vídeo adicionado.");
  };

  const toggleVideo = (id: string) => {
    const next = videos.map((video) => (video.id === id ? { ...video, enabled: !video.enabled } : video));
    setVideos(next);
    saveVideos(next);
  };

  const removeVideo = (id: string) => {
    const next = videos.filter((video) => video.id !== id);
    setVideos(next);
    saveVideos(next);
    setMessage("Vídeo removido.");
  };

  const handleFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    setUploadError("");
    const next = [...media];
    for (const file of Array.from(files)) {
      if (!isAcceptedMedia(file)) {
        setUploadError(`Arquivo não suportado: ${file.name}`);
        continue;
      }
      const limit = maxSizeFor(file);
      if (file.size > limit) {
        setUploadError(`${file.name}: limite de ${formatSize(limit)}.`);
        continue;
      }
      const id = crypto.randomUUID();
      const type = file.type === "application/pdf" ? "pdf" : file.type.startsWith("video/") ? "video" : "image";
      const item = {
        id,
        name: file.name,
        type,
        enabled: true,
        size: file.size,
        mimeType: file.type,
        dataUrl: await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = reject;
          reader.readAsDataURL(file);
        }),
      } as MediaItem;
      try {
        await putMediaBlob(id, file);
      } catch {
        // O dataUrl permanece como fallback para ambientes sem IndexedDB.
      }
      next.push(item);
    }
    setMedia(next);
    saveMedia(next);
  };

  const toggleMedia = (id: string) => {
    const next = media.map((item) => (item.id === id ? { ...item, enabled: !item.enabled } : item));
    setMedia(next);
    saveMedia(next);
  };

  const removeMedia = async (id: string) => {
    const next = media.filter((item) => item.id !== id);
    setMedia(next);
    saveMedia(next);
    await deleteMediaBlob(id);
    setMessage("Mídia removida.");
  };

  return (
    <main className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-4">
          <div>
            <h1 className="text-xl font-semibold">Painel Administrativo</h1>
            <p className="text-sm text-muted-foreground">Gerencie vídeos e mídias do banner.</p>
          </div>
          <div className="flex items-center gap-3">
            <BrasiliaClock />
            <Link to="/" className="rounded-md border border-border px-3 py-2 text-sm font-medium hover:bg-accent">Voltar</Link>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl space-y-8 px-6 py-8">
        <section className="rounded-xl border border-border bg-card p-6 shadow-sm">
          <div className="mb-5 flex items-center gap-3">
            <Film className="h-5 w-5" />
            <div>
              <h2 className="font-semibold">Vídeos do YouTube</h2>
              <p className="text-sm text-muted-foreground">Adicione e ative os vídeos exibidos no banner.</p>
            </div>
          </div>
          <div className="grid gap-3 md:grid-cols-[1fr_1fr_auto]">
            <Input value={videoUrl} onChange={(event) => setVideoUrl(event.target.value)} placeholder="Link do YouTube" />
            <Input value={videoTitle} onChange={(event) => setVideoTitle(event.target.value)} placeholder="Título (opcional)" />
            <Button type="button" onClick={addVideo}>Adicionar</Button>
          </div>
          <div className="mt-6 divide-y divide-border rounded-lg border border-border">
            {videos.length ? videos.map((video) => (
              <div key={video.id} className="flex items-center justify-between gap-4 p-4">
                <div className="min-w-0"><p className="truncate font-medium">{video.title}</p><p className="text-xs text-muted-foreground">{video.youtubeId}</p></div>
                <div className="flex items-center gap-3"><Switch checked={video.enabled !== false} onCheckedChange={() => toggleVideo(video.id)} /><Button variant="outline" size="sm" onClick={() => removeVideo(video.id)}>Remover</Button></div>
              </div>
            )) : <p className="p-4 text-sm text-muted-foreground">Nenhum vídeo cadastrado.</p>}
          </div>
        </section>

        <section className="rounded-xl border border-border bg-card p-6 shadow-sm">
          <div className="mb-5 flex items-center gap-3">
            <FileText className="h-5 w-5" />
            <div><h2 className="font-semibold">Imagens, PDFs e vídeos locais</h2><p className="text-sm text-muted-foreground">Faça upload das mídias exibidas no banner.</p></div>
          </div>
          <input ref={fileInputRef} type="file" multiple accept="image/*,application/pdf,video/*" className="hidden" onChange={(event) => { void handleFiles(event.target.files); event.currentTarget.value = ""; }} />
          <Button type="button" onClick={() => fileInputRef.current?.click()}>Selecionar arquivos</Button>
          {uploadError && <p className="mt-3 text-sm text-destructive">{uploadError}</p>}
          <div className="mt-6 divide-y divide-border rounded-lg border border-border">
            {media.length ? media.map((item) => (
              <div key={item.id} className="flex items-center justify-between gap-4 p-4">
                <div className="min-w-0"><p className="truncate font-medium">{item.name}</p><p className="text-xs text-muted-foreground">{item.type} · {formatSize(item.size ?? 0)}</p></div>
                <div className="flex items-center gap-3"><Switch checked={item.enabled !== false} onCheckedChange={() => toggleMedia(item.id)} /><Button variant="outline" size="sm" onClick={() => void removeMedia(item.id)}>Remover</Button></div>
              </div>
            )) : <p className="p-4 text-sm text-muted-foreground">Nenhuma mídia cadastrada.</p>}
          </div>
        </section>

        {message && <p className="text-sm text-muted-foreground">{message}</p>}
      </div>
    </main>
  );
}
