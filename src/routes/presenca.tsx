import { createFileRoute } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { getEmpresaAtiva } from "@/lib/empresa";
import { empresaDaOperacao } from "@/lib/cadastros-empresa";

export const Route = createFileRoute("/presenca")({
  staticData: { sitemap: false },
  component: PresencaPage,
});

interface ColaboradorItem {
  id: string;
  titulo: string;
  detalhes: {
    cargo?: string;
    status?: string;
    presenca_diaria?: Record<string, "presente" | "meio_dia" | "falta" | "falta_justificada">;
  };
}

function PresencaPage() {
  const { empresaId, isSuperAdmin } = useAuth();
  const empresa = empresaDaOperacao(isSuperAdmin, empresaId, getEmpresaAtiva());
  const [colaboradores, setColaboradores] = useState<ColaboradorItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [turno, setTurno] = useState<"08:00" | "14:00">("08:00");
  const hoje = new Date().toISOString().split("T")[0];
  const [dataSel, setDataSel] = useState(hoje);

  async function carregar() {
    if (!empresa) { setLoading(false); return; }
    setLoading(true);
    const { data, error } = await supabase
      .from("transacoes_financeiras" as any)
      .select("*")
      .eq("empresa_id", empresa)
      .eq("subaba", "funcionarios");
    if (!error && data) {
      const ativos = (data as unknown as ColaboradorItem[]).filter(
        (c) => c.detalhes?.status !== "demitido"
      );
      setColaboradores(ativos);
    }
    setLoading(false);
  }

  useEffect(() => {
    void carregar();
  }, [empresa]);

  async function registrarPresenca(id: string, status: "presente" | "meio_dia" | "falta" | "falta_justificada") {
    const item = colaboradores.find((c) => c.id === id);
    if (!item) return;
    const historico = item.detalhes?.presenca_diaria || {};
    const chave = `${dataSel}_${turno}`;
    const novosDetalhes = {
      ...item.detalhes,
      presenca_diaria: { ...historico, [chave]: status },
    };
    const { error } = await supabase
      .from("transacoes_financeiras" as any)
      .update({ detalhes: novosDetalhes })
      .eq("id", id);
    if (error) {
      toast.error("Erro ao registrar presença: " + error.message);
    } else {
      toast.success(`Presença registrada para ${item.titulo} (${turno})`);
      setColaboradores(
        colaboradores.map((c) => (c.id === id ? { ...c, detalhes: novosDetalhes } : c))
      );
    }
  }

  async function marcarTodos(status: "presente" | "meio_dia" | "falta" | "falta_justificada") {
    for (const c of colaboradores) {
      await registrarPresenca(c.id, status);
    }
    toast.success("Todos marcados como " + status);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold uppercase">Chamada de Presença</h1>
          <p className="text-sm text-muted-foreground">Controle diário (08:00 e 14:00) para colaboradores ativos</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <input
            type="date"
            aria-label="Data da chamada"
            className="h-9 rounded-md border px-2 text-sm bg-background"
            value={dataSel}
            onChange={(e) => setDataSel(e.target.value)}
          />
          <div className="flex rounded-md border p-0.5 bg-muted">
            <button
              onClick={() => setTurno("08:00")}
              className={`px-3 py-1 text-xs rounded ${turno === "08:00" ? "bg-primary text-primary-foreground font-semibold" : ""}`}
            >
              08:00 (Manhã)
            </button>
            <button
              onClick={() => setTurno("14:00")}
              className={`px-3 py-1 text-xs rounded ${turno === "14:00" ? "bg-primary text-primary-foreground font-semibold" : ""}`}
            >
              14:00 (Tarde)
            </button>
          </div>
        </div>
      </div>

      {!empresa && <p className="text-sm text-destructive">Selecione uma empresa no topo.</p>}

      {empresa && (
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={() => marcarTodos("presente")}>Marcar Todos Presentes</Button>
          <Button size="sm" variant="outline" onClick={() => marcarTodos("falta")}>Marcar Todos Falta</Button>
        </div>
      )}

      <div className="bg-card border rounded-xl divide-y">
        {colaboradores.map((c) => {
          const chave = `${dataSel}_${turno}`;
          const atual = c.detalhes?.presenca_diaria?.[chave] || "presente";
          return (
            <div key={c.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="font-bold text-base">{c.titulo}</div>
                <div className="text-xs text-muted-foreground">Cargo: {c.detalhes?.cargo || "Colaborador"}</div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <Button
                  size="sm"
                  variant={atual === "presente" ? "default" : "outline"}
                  className={atual === "presente" ? "bg-green-600 hover:bg-green-700 text-white" : ""}
                  onClick={() => registrarPresenca(c.id, "presente")}
                >
                  Presente (1.0)
                </Button>
                <Button
                  size="sm"
                  variant={atual === "meio_dia" ? "default" : "outline"}
                  className={atual === "meio_dia" ? "bg-amber-600 hover:bg-amber-700 text-white" : ""}
                  onClick={() => registrarPresenca(c.id, "meio_dia")}
                >
                  Meio Dia (0.5)
                </Button>
                <Button
                  size="sm"
                  variant={atual === "falta" ? "default" : "outline"}
                  className={atual === "falta" ? "bg-destructive text-destructive-foreground" : ""}
                  onClick={() => registrarPresenca(c.id, "falta")}
                >
                  Falta (1.0)
                </Button>
                <Button
                  size="sm"
                  variant={atual === "falta_justificada" ? "default" : "outline"}
                  className={atual === "falta_justificada" ? "bg-blue-600 text-white" : ""}
                  onClick={() => registrarPresenca(c.id, "falta_justificada")}
                >
                  Atestado / Justificada
                </Button>
              </div>
            </div>
          );
        })}
        {!colaboradores.length && !loading && (
          <div className="p-6 text-center text-sm text-muted-foreground">Nenhum colaborador ativo cadastrado.</div>
        )}
      </div>
    </div>
  );
}
