import { createFileRoute } from "@tanstack/react-router";
import { FinanceiroPagina } from "@/components/FinanceiroPagina";
import { TelaServidorWeb } from "@/components/TelaServidorWeb";

export const Route = createFileRoute("/financeiro")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { title: "Financeiro — Gestor Florestal" },
      { name: "description", content: "Controle financeiro e relatórios de receitas e despesas." },
      { property: "og:title", content: "Financeiro — Gestor Florestal" },
      { property: "og:description", content: "Controle financeiro e relatórios de receitas e despesas." },
    ],
  }),
  component: () => <TelaServidorWeb titulo="Financeiro"><FinanceiroPagina /></TelaServidorWeb>,
});
