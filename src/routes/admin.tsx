import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  extractYouTubeId,
  loadVideos,
  saveVideos,
  type VideoItem,
} from "@/lib/videos";
import {
  MAX_MEDIA_SIZE,
  formatSize,
  isAcceptedMedia,
  loadMedia,
  readFileAsDataUrl,
  saveMedia,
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

function Admin() {
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [media, setMedia] = useState<MediaItem[]>([]);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);


  useEffect(() => {
    setVideos(loadVideos());
    setMedia(loadMedia());
  }, []);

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
    const accepted: MediaItem[] = [];
    let err: string | null = null;
    for (const file of Array.from(files)) {
      const type = isAcceptedMedia(file);
      if (!type) {
        err = "Apenas imagens (JPG, PNG, WEBP…) e arquivos PDF são aceitos.";
        continue;
      }
      if (file.size > MAX_MEDIA_SIZE) {
        err = `"${file.name}" excede o limite de ${formatSize(MAX_MEDIA_SIZE)}.`;
        continue;
      }
      accepted.push({
        id: crypto.randomUUID(),
        name: file.name,
        type,
        size: file.size,
        dataUrl: await readFileAsDataUrl(file),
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
        <div className="flex items-center justify-between gap-4">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Painel administrativo
          </h1>
          <Link
            to="/"
            className="text-sm font-medium text-muted-foreground hover:text-foreground"
          >
            Ver site
          </Link>
        </div>
        <p className="mt-2 text-sm text-muted-foreground">
          Adicione links de vídeos do YouTube. O banner exibe um deles de forma
          aleatória a cada carregamento da página.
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
      </div>
    </main>
  );
}
