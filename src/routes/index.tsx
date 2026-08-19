import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { embedUrl, loadVideos, pickRandom, type VideoItem } from "@/lib/videos";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Banner de Vídeos em Tela Cheia" },
      {
        name: "description",
        content:
          "Banner full screen que exibe aleatoriamente vídeos do YouTube cadastrados no painel administrativo.",
      },
      { property: "og:title", content: "Banner de Vídeos em Tela Cheia" },
      {
        property: "og:description",
        content: "Exibição randômica de vídeos do YouTube em formato full screen.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  const [video, setVideo] = useState<VideoItem | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setVideo(pickRandom(loadVideos()));
    setReady(true);
  }, []);

  return (
    <main className="min-h-screen bg-background">
      <h1 className="sr-only">Banner de vídeos em tela cheia</h1>
      <section className="relative h-screen w-full overflow-hidden bg-foreground/95">
        {video ? (
          <iframe
            key={video.id}
            title="Vídeo em destaque"
            src={embedUrl(video.youtubeId)}
            allow="autoplay; encrypted-media; picture-in-picture"
            allowFullScreen
            className="pointer-events-none absolute left-1/2 top-1/2 h-[56.25vw] min-h-full w-[177.77vh] min-w-full -translate-x-1/2 -translate-y-1/2 border-0"
          />
        ) : (
          ready && (
            <div className="flex h-full w-full items-center justify-center px-6 text-center">
              <div className="max-w-md">
                <p className="text-lg font-medium text-background">
                  Nenhum vídeo cadastrado
                </p>
                <p className="mt-2 text-sm text-background/70">
                  Adicione links do YouTube no painel administrativo.
                </p>
                <Link
                  to="/admin"
                  className="mt-6 inline-flex items-center justify-center rounded-md bg-background px-4 py-2 text-sm font-medium text-foreground transition-opacity hover:opacity-90"
                >
                  Abrir painel
                </Link>
              </div>
            </div>
          )
        )}
        <Link
          to="/admin"
          className="absolute bottom-4 right-4 rounded-md bg-background/80 px-3 py-1.5 text-xs font-medium text-foreground backdrop-blur transition-opacity hover:opacity-90"
        >
          Painel
        </Link>
      </section>
    </main>
  );
}
