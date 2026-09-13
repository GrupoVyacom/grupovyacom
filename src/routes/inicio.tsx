import { createFileRoute, Link } from "@tanstack/react-router";
import { Play } from "lucide-react";
import logoAsset from "@/assets/grupo_vyacom.png.asset.json";

export const Route = createFileRoute("/inicio")({
  head: () => ({
    meta: [
      { title: "Grupo Vyacom | Tela Inicial" },
      { name: "description", content: "Tela inicial do Grupo Vyacom." },
    ],
  }),
  component: Inicio,
});

function Inicio() {
  return (
    <main className="min-h-screen bg-background text-foreground">
      <section className="flex min-h-screen flex-col items-center justify-center gap-8 px-6 text-center">
        <img
          src={logoAsset.url}
          alt="Grupo Vyacom"
          className="max-h-[40vh] w-auto max-w-[80vw] object-contain"
        />
        <div className="flex flex-col items-center gap-4">
          <h1 className="text-2xl font-semibold">Grupo Vyacom</h1>
          <p className="text-muted-foreground">Tela inicial</p>
          <Link
            to="/"
            className="inline-flex items-center justify-center gap-2 rounded-md bg-foreground px-5 py-3 text-sm font-medium text-background transition-opacity hover:opacity-90"
          >
            <Play className="h-4 w-4" />
            EXIBIR CONTEÚDOS
          </Link>
        </div>
      </section>
    </main>
  );
}
