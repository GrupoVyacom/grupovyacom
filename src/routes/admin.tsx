import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Clock, FileText, Film, Home, Play } from "lucide-react";
import { brasiliaDate, brasiliaTime } from "@/lib/schedule";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { gateStatus } from "@/lib/gate.functions";
import { extractYouTubeId, loadVideos, saveVideos, type VideoItem } from "@/lib/videos";
import { formatSize, isAcceptedMedia, loadMedia, maxSizeFor, putMediaBlob, deleteMediaBlob, saveMedia, type MediaItem } from "@/lib/media";

export const Route = createFileRoute("/admin")({
  beforeLoad: async () => {
    const { unlocked } = await gateStatus();
    if (!unlocked) throw redirect({ to: "/" });
  },
  head: () => ({ meta: [{ title: "Painel Administrativo | Banner de Vídeos" }] }),
  component: Admin,
});

function BrasiliaClock() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => { setNow(new Date()); const id = window.setInterval(() => setNow(new Date()), 1000); return () => window.clearInterval(id); }, []);
  return <div className="flex shrink-0 items-center gap-2 rounded-md border border-border bg-card px-3 py-2"><Clock className="h-4 w-4 text-muted-foreground" /><div className="leading-tight"><p className="text-sm font-semibold tabular-nums">{now ? brasiliaTime(now) : "--:--:--"}</p><p className="text-[11px] text-muted-foreground">{now ? `Brasília · ${brasiliaDate(now)}` : "Horário de Brasília"}</p></div></div>;
}

function Admin() {
  const [videos, setVideos] = useState<VideoItem[]>(() => loadVideos());
  const [media, setMedia] = useState<MediaItem[]>(() => loadMedia());
  const [videoUrl, setVideoUrl] = useState("");
  const [videoTitle, setVideoTitle] = useState("");
  const [videoStartAt, setVideoStartAt] = useState("");
  const [message, setMessage] = useState("");
  const [uploadError, setUploadError] = useState("");
  const [mediaStartAt, setMediaStartAt] = useState("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const addVideo = () => {
    const youtubeId = extractYouTubeId(videoUrl.trim());
    if (!youtubeId) return setMessage("Informe um link válido do YouTube.");
    const item = { id: crypto.randomUUID(), url: videoUrl.trim(), youtubeId, title: videoTitle.trim() || "Vídeo", enabled: true, startAt: videoStartAt || undefined, createdAt: Date.now() } as VideoItem;
    const next = [...videos, item]; setVideos(next); saveVideos(next); setVideoUrl(""); setVideoTitle(""); setVideoStartAt(""); setMessage("Vídeo adicionado.");
  };
  const updateVideoStartAt = (id: string, startAt: string) => { const next = videos.map((v) => v.id === id ? { ...v, startAt: startAt || undefined } : v); setVideos(next); saveVideos(next); };
  const toggleVideo = (id: string) => { const next = videos.map((v) => v.id === id ? { ...v, enabled: !v.enabled } : v); setVideos(next); saveVideos(next); };
  const removeVideo = (id: string) => { const next = videos.filter((v) => v.id !== id); setVideos(next); saveVideos(next); setMessage("Vídeo removido."); };
  const handleFiles = async (files: FileList | null) => {
    if (!files?.length) return; setUploadError(""); const next = [...media];
    for (const file of Array.from(files)) { const type = isAcceptedMedia(file); if (!type) { setUploadError(`Arquivo não suportado: ${file.name}`); continue; } const limit = maxSizeFor(type); if (file.size > limit) { setUploadError(`${file.name}: limite de ${formatSize(limit)}.`); continue; }
      const id = crypto.randomUUID(); const dataUrl = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = reject; reader.readAsDataURL(file); });
      try { await putMediaBlob(id, file); } catch {}
      next.push({ id, name: file.name, type, enabled: true, size: file.size, mimeType: file.type, dataUrl, blobKey: id, startAt: mediaStartAt || undefined, createdAt: Date.now() });
    }
    setMedia(next); saveMedia(next); setMediaStartAt("");
  };
  const updateMediaStartAt = (id: string, startAt: string) => { const next = media.map((m) => m.id === id ? { ...m, startAt: startAt || undefined } : m); setMedia(next); saveMedia(next); };
  const toggleMedia = (id: string) => { const next = media.map((m) => m.id === id ? { ...m, enabled: !m.enabled } : m); setMedia(next); saveMedia(next); };
  const removeMedia = async (id: string) => { const next = media.filter((m) => m.id !== id); setMedia(next); saveMedia(next); await deleteMediaBlob(id); setMessage("Mídia removida."); };

  return <main className="min-h-screen bg-background text-foreground">
    <header className="border-b border-border bg-card"><div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-4"><div><h1 className="text-xl font-semibold">Painel Administrativo</h1><p className="text-sm text-muted-foreground">Gerencie vídeos e mídias do banner.</p></div><div className="flex items-center gap-3"><BrasiliaClock /><Link to="/" className="inline-flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm font-medium hover:bg-accent"><Home className="h-4 w-4" />HOME</Link><Link to="/" className="inline-flex items-center gap-2 rounded-md bg-foreground px-3 py-2 text-sm font-medium text-background hover:opacity-90"><Play className="h-4 w-4" />EXIBIR</Link></div></div></header>
    <div className="mx-auto max-w-6xl space-y-8 px-6 py-8">
      <section className="rounded-xl border border-border bg-card p-6 shadow-sm"><div className="mb-5 flex items-center gap-3"><Film className="h-5 w-5" /><div><h2 className="font-semibold">Vídeos do YouTube</h2><p className="text-sm text-muted-foreground">A exibição segue a ordem de inclusão dos vídeos. O relógio define a partir de que horário o vídeo fica disponível.</p></div></div>
        <div className="grid gap-3 md:grid-cols-[1fr_1fr_150px_auto]"><Input value={videoUrl} onChange={(e) => setVideoUrl(e.target.value)} placeholder="Link do YouTube" /><Input value={videoTitle} onChange={(e) => setVideoTitle(e.target.value)} placeholder="Título (opcional)" /><Input type="time" value={videoStartAt} onChange={(e) => setVideoStartAt(e.target.value)} aria-label="Horário de início" /><Button type="button" onClick={addVideo}>Adicionar</Button></div>
        <div className="mt-6 divide-y divide-border rounded-lg border border-border">{videos.length ? videos.map((video, i) => <div key={video.id} className="flex items-center justify-between gap-4 p-4"><div className="min-w-0"><p className="truncate font-medium">{i + 1}. {video.title ?? "Vídeo"}</p><p className="text-xs text-muted-foreground">{video.youtubeId}</p></div><div className="flex items-center gap-3"><label className="flex items-center gap-2 text-xs text-muted-foreground"><Clock className="h-4 w-4" /><Input type="time" value={video.startAt ?? ""} onChange={(e) => updateVideoStartAt(video.id, e.target.value)} className="w-[120px]" /></label><Switch checked={video.enabled !== false} onCheckedChange={() => toggleVideo(video.id)} /><Button variant="outline" size="sm" onClick={() => removeVideo(video.id)}>Remover</Button></div></div>) : <p className="p-4 text-sm text-muted-foreground">Nenhum vídeo cadastrado.</p>}</div>
      </section>
      <section className="rounded-xl border border-border bg-card p-6 shadow-sm"><div className="mb-5 flex items-center gap-3"><FileText className="h-5 w-5" /><div><h2 className="font-semibold">Imagens, PDFs e vídeos locais</h2><p className="text-sm text-muted-foreground">Depois dos vídeos do YouTube, os conteúdos locais são exibidos na ordem de inclusão.</p></div></div>
        <div className="flex flex-wrap items-center gap-3"><input ref={fileInputRef} type="file" multiple accept="image/*,application/pdf,video/*" className="hidden" onChange={(e) => { void handleFiles(e.target.files); e.currentTarget.value = ""; }} /><Button type="button" onClick={() => fileInputRef.current?.click()}>Selecionar arquivos</Button><label className="flex items-center gap-2 text-sm text-muted-foreground"><Clock className="h-4 w-4" /><Input type="time" value={mediaStartAt} onChange={(e) => setMediaStartAt(e.target.value)} className="w-[140px]" /> Horário inicial</label></div>
        {uploadError && <p className="mt-3 text-sm text-destructive">{uploadError}</p>}
        <div className="mt-6 divide-y divide-border rounded-lg border border-border">{media.length ? media.map((item, i) => <div key={item.id} className="flex items-center justify-between gap-4 p-4"><div className="min-w-0"><p className="truncate font-medium">{i + 1}. {item.name}</p><p className="text-xs text-muted-foreground">{item.type} · {formatSize(item.size ?? 0)}</p></div><div className="flex items-center gap-3"><label className="flex items-center gap-2 text-xs text-muted-foreground"><Clock className="h-4 w-4" /><Input type="time" value={item.startAt ?? ""} onChange={(e) => updateMediaStartAt(item.id, e.target.value)} className="w-[120px]" /></label><Switch checked={item.enabled !== false} onCheckedChange={() => toggleMedia(item.id)} /><Button variant="outline" size="sm" onClick={() => void removeMedia(item.id)}>Remover</Button></div></div>) : <p className="p-4 text-sm text-muted-foreground">Nenhuma mídia cadastrada.</p>}</div>
      </section>
      {message && <p className="text-sm text-muted-foreground">{message}</p>}
    </div>
  </main>;
}
