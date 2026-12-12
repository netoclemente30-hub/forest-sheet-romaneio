import { useState, useEffect } from "react";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { toast } from "sonner";
import { DollarSign, Plus, TrendingUp, TrendingDown, Wallet, Trash2 } from "lucide-react";

interface Transacao {
  id: string;
  tipo: "receita" | "despesa";
  categoria: string;
  descricao: string;
  valor: number;
  data: string;
  criado_em: string;
}

export function FinanceiroPagina() {
  const { session, empresaId, isSuperAdmin, papel } = useAuth();
  const [transacoes, setTransacoes] = useState<Transacao[]>([]);
  const [loading, setLoading] = useState(true);
  const [tipo, setTipo] = useState<"receita" | "despesa">("receita");
  const [categoria, setCategoria] = useState("Venda de Madeira");
  const [descricao, setDescricao] = useState("");
  const [valor, setValor] = useState("");
  const [data, setData] = useState(new Date().toISOString().split("T")[0]);
  const [busy, setBusy] = useState(false);

  const empresaAtiva = isSuperAdmin ? localStorage.getItem(`empresa-selecionada:${session?.user.id}`) || empresaId : empresaId;

  async function carregar() {
    if (!empresaAtiva && !isSuperAdmin) {
      setLoading(false);
      return;
    }
    setLoading(true);
    let query = (supabase as unknown as { from: (t: string) => any }).from("transacoes_financeiras").select("*").order("data", { ascending: false });
    if (empresaAtiva) {
      query = query.eq("empresa_id", empresaAtiva);
    }
    const { data: dados, error } = await query;
    if (error) {
      // If table doesn't exist yet or RLS blocks
      console.warn(error.message);
      setTransacoes([]);
    } else {
      setTransacoes((dados as Transacao[]) ?? []);
    }
    setLoading(false);
  }

  useEffect(() => {
    void carregar();
  }, [empresaAtiva]);

  async function adicionarTransacao(e: React.FormEvent) {
    e.preventDefault();
    if (!empresaAtiva) {
      toast.error("Selecione uma empresa ativa.");
      return;
    }
    const numValor = parseFloat(valor);
    if (isNaN(numValor) || numValor <= 0) {
      toast.error("Informe um valor válido.");
      return;
    }
    setBusy(true);
    try {
      const { error } = await (supabase as unknown as { from: (t: string) => any }).from("transacoes_financeiras").insert({
        empresa_id: empresaAtiva,
        tipo,
        categoria,
        descricao,
        valor: numValor,
        data,
      });
      if (error) throw error;
      toast.success("Transação financeira registrada com sucesso.");
      setDescricao("");
      setValor("");
      void carregar();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao salvar transação");
    }
    setBusy(false);
  }

  async function excluir(id: string) {
    if (!confirm("Excluir esta transação financeira?")) return;
    try {
      const { error } = await (supabase as unknown as { from: (t: string) => any }).from("transacoes_financeiras").delete().eq("id", id);
      if (error) throw error;
      toast.success("Transação excluída.");
      void carregar();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao excluir");
    }
  }

  const totalReceitas = transacoes.filter((t) => t.tipo === "receita").reduce((acc, t) => acc + Number(t.valor), 0);
  const totalDespesas = transacoes.filter((t) => t.tipo === "despesa").reduce((acc, t) => acc + Number(t.valor), 0);
  const saldo = totalReceitas - totalDespesas;

  // Check access control on client side as well
  const permitido = papel === "superadmin" || papel === "admin_empresa" || papel === "gerente_escritorio" || isSuperAdmin;
  if (!permitido) {
    return (
      <div role="alert" className="rounded-xl border p-6 text-center space-y-2">
        <DollarSign className="size-10 mx-auto text-muted-foreground" />
        <h2 className="text-xl font-bold">Acesso Restrito ao Módulo Financeiro</h2>
        <p className="text-sm text-muted-foreground">
          Apenas Administradores e Gerentes de Escritório podem acessar os registros financeiros.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold uppercase flex items-center gap-2">
            <DollarSign className="size-8 text-primary" /> Módulo Financeiro
          </h1>
          <p className="text-sm text-muted-foreground">
            Gestão de receitas, despesas e fluxo de caixa da empresa florestal.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Receitas</CardTitle>
            <TrendingUp className="size-4 text-emerald-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-emerald-600">
              R$ {totalReceitas.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Despesas</CardTitle>
            <TrendingDown className="size-4 text-destructive" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-destructive">
              R$ {totalDespesas.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Saldo Líquido</CardTitle>
            <Wallet className="size-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className={`text-2xl font-bold ${saldo >= 0 ? "text-primary" : "text-destructive"}`}>
              R$ {saldo.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
            </div>
          </CardContent>
        </Card>
      </div>

      <form onSubmit={adicionarTransacao} className="bg-card border rounded-xl p-4 space-y-4">
        <h3 className="font-semibold text-base">Nova Transação</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
          <div>
            <Label className="text-xs">Tipo</Label>
            <select
              value={tipo}
              onChange={(e) => setTipo(e.target.value as "receita" | "despesa")}
              className="w-full h-11 rounded-md border bg-background px-3 text-sm"
            >
              <option value="receita">Receita</option>
              <option value="despesa">Despesa</option>
            </select>
          </div>
          <div>
            <Label className="text-xs">Categoria</Label>
            <Input
              value={categoria}
              onChange={(e) => setCategoria(e.target.value)}
              placeholder="Ex.: Venda, Insumos, Combustível"
              required
              className="h-11"
            />
          </div>
          <div>
            <Label className="text-xs">Descrição</Label>
            <Input
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              placeholder="Detalhe da transação"
              required
              className="h-11"
            />
          </div>
          <div>
            <Label className="text-xs">Valor (R$)</Label>
            <Input
              type="number"
              step="0.01"
              min="0.01"
              value={valor}
              onChange={(e) => setValor(e.target.value)}
              placeholder="0,00"
              required
              className="h-11"
            />
          </div>
          <div>
            <Label className="text-xs">Data</Label>
            <Input
              type="date"
              value={data}
              onChange={(e) => setData(e.target.value)}
              required
              className="h-11"
            />
          </div>
        </div>
        <Button type="submit" className="h-11 w-full md:w-auto" disabled={busy}>
          <Plus className="size-4 mr-1" /> Adicionar Transação
        </Button>
      </form>

      <div className="bg-card border rounded-xl divide-y">
        <div className="p-4 font-semibold text-sm">Histórico de Transações</div>
        {loading ? (
          <div className="p-4 text-sm text-muted-foreground">Carregando transações…</div>
        ) : transacoes.length === 0 ? (
          <div className="p-4 text-sm text-muted-foreground">Nenhuma transação financeira registrada.</div>
        ) : (
          transacoes.map((t) => (
            <div key={t.id} className="p-4 flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="font-medium flex items-center gap-2">
                  <span className={`px-2 py-0.5 rounded text-xs font-semibold ${t.tipo === "receita" ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200" : "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200"}`}>
                    {t.tipo.toUpperCase()}
                  </span>
                  <span>{t.categoria}</span>
                  <span className="text-muted-foreground text-xs">· {t.data}</span>
                </div>
                <div className="text-sm text-muted-foreground">{t.descricao}</div>
              </div>
              <div className="flex items-center gap-3">
                <span className={`font-bold ${t.tipo === "receita" ? "text-emerald-600" : "text-destructive"}`}>
                  {t.tipo === "receita" ? "+" : "-"} R$ {Number(t.valor).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                </span>
                <Button size="icon" variant="ghost" aria-label="Excluir" onClick={() => excluir(t.id)}>
                  <Trash2 className="size-4" />
                </Button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
