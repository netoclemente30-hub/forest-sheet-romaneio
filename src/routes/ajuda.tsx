import { createFileRoute } from "@tanstack/react-router";
import { Download, BookOpen } from "lucide-react";
import { Button } from "@/components/ui/button";

const PDF = "/downloads/manual-gestor-florestal.pdf";

export const Route = createFileRoute("/ajuda")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: "Ajuda e manual — Gestor Florestal" },
      { name: "description", content: "Manual operacional do Gestor Florestal para equipes de campo e escritório." },
      { property: "og:title", content: "Ajuda e manual — Gestor Florestal" },
      { property: "og:description", content: "Manual operacional do Gestor Florestal para equipes de campo e escritório." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Ajuda,
});

function Ajuda() {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <BookOpen className="h-6 w-6 text-primary" />
          <div>
            <h1 className="text-xl font-semibold">Manual operacional</h1>
            <p className="text-sm text-muted-foreground">Guia de uso para as equipes de campo e escritório.</p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button asChild variant="outline"><a href={PDF} target="_blank" rel="noopener">Abrir em tela cheia</a></Button>
          <Button asChild><a href={PDF} download="Manual_Gestor_Florestal.pdf"><Download className="mr-2 h-4 w-4" />Baixar PDF</a></Button>
        </div>
      </div>
      <section className="space-y-4 rounded-lg border bg-card p-4" aria-labelledby="titulo-extensao-dof">
        <div>
          <h2 id="titulo-extensao-dof" className="text-lg font-semibold">Extensão DOF Plus (Navegador — Chrome e Edge)</h2>
          <p className="text-sm text-muted-foreground">Instale a extensão no navegador do computador.</p>
        </div>
        <Button asChild><a href="/extensao-dof-plus.zip" download="extensao-dof-plus.zip"><Download className="mr-2 h-4 w-4" />Baixar Extensão DOF Plus (.zip)</a></Button>
        <div className="space-y-3 rounded-md border bg-background p-4">
          <h3 className="font-semibold">Como instalar</h3>
          <ol className="list-decimal space-y-2 pl-5 text-sm">
            <li>Clique no botão acima para baixar o arquivo <strong>extensao-dof-plus.zip</strong>.</li>
            <li>Abra a pasta Downloads, clique com o botão direito no arquivo e escolha <strong>Extrair tudo...</strong>. Extraia para uma pasta comum e use a pasta interna onde está o arquivo <strong>manifest.json</strong>.</li>
            <li>Abra o Google Chrome ou Microsoft Edge, digite <strong>chrome://extensions</strong> ou <strong>edge://extensions</strong> na barra de endereços e pressione Enter.</li>
            <li>No canto superior direito, ative <strong>Modo do desenvolvedor</strong>.</li>
            <li>Clique em <strong>Carregar sem compactação</strong> e selecione a pasta extraída <strong>extensao-dof-plus</strong> que contém o manifest.json.</li>
            <li>Clique no ícone de quebra-cabeça no topo do navegador e fixe o alfinete ao lado de <strong>DOF Plus</strong>.</li>
          </ol>
        </div>
        <p className="rounded-md border border-amber-400 bg-amber-50 p-3 text-sm text-amber-950">Não apague a pasta extraída do computador após instalar, pois o navegador usa essa pasta para manter a extensão ativa.</p>
      </section>
      <section className="space-y-4 rounded-lg border bg-card p-4" aria-labelledby="titulo-aplicativo-android">
        <div>
          <h2 id="titulo-aplicativo-android" className="text-lg font-semibold">Aplicativo Android (Sempre Atualizado — APK)</h2>
          <p className="text-sm text-muted-foreground">Baixe a versão mais recente disponível para o celular Android.</p>
        </div>
        <Button asChild><a href="https://github.com/netoclemente30-hub/forest-sheet-romaneio/releases/latest/download/gestor-florestal.apk" target="_blank" rel="noopener noreferrer"><Download className="mr-2 h-4 w-4" />Baixar Aplicativo Android (.apk)</a></Button>
        <div className="space-y-3 rounded-md border bg-background p-4">
          <h3 className="font-semibold">Como instalar</h3>
          <ol className="list-decimal space-y-2 pl-5 text-sm">
            <li>Toque no botão acima pelo navegador do celular para baixar o arquivo <strong>gestor-florestal.apk</strong>.</li>
            <li>Ao concluir, toque em <strong>Abrir</strong> ou abra <strong>Meus Arquivos / Downloads</strong> e toque no arquivo baixado.</li>
            <li>Se o Android pedir permissão para instalar aplicativos desta fonte, toque em <strong>Configurações</strong> e ative <strong>Permitir desta fonte</strong>.</li>
            <li>Volte e toque em <strong>Instalar</strong>. Para atualizar, baixe novamente e instale por cima, se a assinatura for compatível. Não desinstale o app sem antes fazer backup dos dados offline.</li>
          </ol>
        </div>
      </section>
      <iframe src={PDF} title="Manual operacional do Gestor Florestal" className="h-[75vh] w-full rounded-md border bg-card" />
    </div>
  );
}
