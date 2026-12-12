import { useState, useEffect } from "react";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { toast } from "sonner";
import {
  DollarSign, Plus, TrendingUp, TrendingDown, Wallet, Trash2, Edit3,
  Users, TreePine, Wrench, Receipt, Truck, AlertTriangle, CheckCircle2, Clock, FileText, Download
} from "lucide-react";

interface LancamentoFinanceiro {
  id: string;
  empresa_id: string;
  subaba: "funcionarios" | "manejos" | "insumos" | "despesas" | "exploracao";
  titulo: string;
  categoria: string;
  descricao: string;
  valor: number;
  data: string;
  status: "pendente" | "pago";
  autex: string | null;
  detalhes: {
    salario_base?: number;
    inss?: number;
    fgts?: number;
    descontos?: number;
    adicionais?: number;
    valor_liquido?: number;
    dias_trabalhados?: number;
    ultima_data_pagamento?: string;
    proxima_data_pagamento?: string;
    cargo?: string;
    quantidade?: number;
    valor_unitario?: number;
    fornecedor?: string;
    volume_m3?: number;
    comprovante?: string;
  };
  criado_em: string;
}

export function FinanceiroPagina() {
  const { session, empresaId, isSuperAdmin, papel } = useAuth();
  const [lancamentos, setLancamentos] = LancamentosState();
  const [loading, setLoading] = useState(true);
  const [subabaAtiva, setSubabaAtiva] = useState<"funcionarios" | "manejos" | "insumos" | "despesas" | "exploracao">("funcionarios");

  // Filtros
  const [mesAno, setMesAno] = useState(new Date().toISOString().slice(0, 7));
  const [quinzena, setQuinzena] = useState<"todas" | "1" | "2" | "mes">("mes");
  const [filtroStatus, setFiltroStatus] = useState<"todos" | "pendente" | "pago">("todos");
  const [busca, setBusca] = useState("");

  // Modal Novo/Editar
  const [modalAberto, setModalAberto] = useState(false);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Campos do Formulário
  const [titulo, setTitulo] = useState("");
  const [categoria, setCategoria] = useState("");
  const [descricao, setDescricao] = useState("");
  const [valor, setValor] = useState("");
  const [data, setData] = useState(new Date().toISOString().split("T")[0]);
  const [status, setStatus] = useState<"pendente" | "pago">("pendente");
  const [autex, setAutex] = useState("");

  // Detalhes específicos
  const [salarioBase, setSalarioBase] = useState("");
  const [descontos, setDescontos] = useState("");
  const [adicionais, setAdicionais] = useState("");
  const [diasTrabalhados, setDiasTrabalhados] = useState("15");
  const [quantidade, setQuantidade] = useState("1");
  const [valorUnitario, setValorUnitario] = useState("");
  const [fornecedor, setFornecedor] = useState("");
  const [volumeM3, setVolumeM3] = useState("");

  function LancamentosState() {
    return useState<LancamentoFinanceiro[]>([]);
  }

  const empresaAtiva = isSuperAdmin ? localStorage.getItem(`empresa-selecionada:${session?.user.id}`) || empresaId : empresaId;

  // Cálculo progressivo de INSS 2026
  function calcularINSS(salario: number): number {
    if (salario <= 0) return 0;
    const faixas = [
      { limite: 1412.00, aliq: 0.075 },
      { limite: 2666.68, aliq: 0.09 },
      { limite: 4000.03, aliq: 0.12 },
      { limite: 7786.02, aliq: 0.14 },
    ];
    let inss = 0;
    let anterior = 0;
    for (const f of faixas) {
      if (salario > anterior) {
        const baseFaixa = Math.min(salario, f.limite) - anterior;
        inss += baseFaixa * f.aliq;
        anterior = f.limite;
      } else {
        break;
      }
    }
    if (salario > 7786.02) inss = 908.85;
    return Math.round(inss * 100) / 100;
  }

  // Auto cálculo para insumos (qtd * valor unitario)
  useEffect(() => {
    if (subabaAtiva === "insumos") {
      const q = parseFloat(quantidade) || 0;
      const vu = parseFloat(valorUnitario) || 0;
      if (q > 0 && vu > 0) {
        setValor((q * vu).toFixed(2));
      }
    }
  }, [quantidade, valorUnitario, subabaAtiva]);

  // Auto cálculo para funcionários (salario_base + adicionais - inss - descontos)
  useEffect(() => {
    if (subabaAtiva === "funcionarios") {
      const sb = parseFloat(salarioBase) || 0;
      const ad = parseFloat(adicionais) || 0;
      const desc = parseFloat(descontos) || 0;
      const inssCalc = calcularINSS(sb);
      const liquido = sb + ad - inssCalc - desc;
      if (liquido >= 0) {
        setValor(liquido.toFixed(2));
      }
    }
  }, [salarioBase, adicionais, descontos, subabaAtiva]);

  async function carregar() {
    if (!empresaAtiva && !isSuperAdmin) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      let query = supabase.from("financeiro_lancamentos" as any).select("*").order("data", { ascending: false });
      if (empresaAtiva) {
        query = query.eq("empresa_id", empresaAtiva);
      }
      const { data: dados, error } = await query;
      if (error) {
        console.warn(error.message);
        setLancamentos([]);
      } else {
        setLancamentos((dados as unknown as LancamentoFinanceiro[]) ?? []);
      }
    } catch (err) {
      console.warn(err);
      setLancamentos([]);
    }
    setLoading(false);
  }

  useEffect(() => {
    void carregar();
  }, [empresaAtiva]);

  function abrirNovo() {
    setEditandoId(null);
    setTitulo("");
    setCategoria(
      subabaAtiva === "funcionarios" ? "Salário / Adiantamento" :
      subabaAtiva === "manejos" ? "Corte e Derrubada" :
      subabaAtiva === "insumos" ? "Óleo Diesel" :
      subabaAtiva === "despesas" ? "Manutenção Geral" : "Frete de Toras"
    );
    setDescricao("");
    setValor("");
    setData(new Date().toISOString().split("T")[0]);
    setStatus("pendente");
    setAutex("");
    setSalarioBase("");
    setDescontos("0");
    setAdicionais("0");
    setDiasTrabalhados("15");
    setQuantidade("1");
    setValorUnitario("");
    setFornecedor("");
    setVolumeM3("");
    setModalAberto(true);
  }

  function abrirEditar(item: LancamentoFinanceiro) {
    setEditandoId(item.id);
    setSubabaAtiva(item.subaba);
    setTitulo(item.titulo);
    setCategoria(item.categoria || "");
    setDescricao(item.descricao || "");
    setValor(item.valor.toString());
    setData(item.data);
    setStatus(item.status);
    setAutex(item.autex || "");
    setSalarioBase(item.detalhes?.salario_base?.toString() || "");
    setDescontos(item.detalhes?.descontos?.toString() || "0");
    setAdicionais(item.detalhes?.adicionais?.toString() || "0");
    setDiasTrabalhados(item.detalhes?.dias_trabalhados?.toString() || "15");
    setQuantidade(item.detalhes?.quantidade?.toString() || "1");
    setValorUnitario(item.detalhes?.valor_unitario?.toString() || "");
    setFornecedor(item.detalhes?.fornecedor || "");
    setVolumeM3(item.detalhes?.volume_m3?.toString() || "");
    setModalAberto(true);
  }

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    if (!empresaAtiva) {
      toast.error("Selecione uma empresa ativa.");
      return;
    }
    const numValor = parseFloat(valor);
    if (isNaN(numValor) || numValor < 0) {
      toast.error("Informe um valor válido.");
      return;
    }
    setBusy(true);
    try {
      const sb = parseFloat(salarioBase) || 0;
      const inssCalc = calcularINSS(sb);
      const fgtsCalc = Math.round(sb * 0.08 * 100) / 100;
      const ad = parseFloat(adicionais) || 0;
      const desc = parseFloat(descontos) || 0;
      const liquido = sb > 0 ? (sb + ad - inssCalc - desc) : numValor;

      const ultimaPag = data;
      const dUltima = new Date(ultimaPag || new Date());
      dUltima.setDate(dUltima.getDate() + 15);
      const proximaPag = dUltima.toISOString().split("T")[0];

      const detalhesPayload = {
        salario_base: sb,
        inss: inssCalc,
        fgts: fgtsCalc,
        descontos: desc,
        adicionais: ad,
        valor_liquido: liquido,
        dias_trabalhados: parseInt(diasTrabalhados) || 15,
        ultima_data_pagamento: ultimaPag,
        proxima_data_pagamento: proximaPag,
        quantidade: parseFloat(quantidade) || 1,
        valor_unitario: parseFloat(valorUnitario) || 0,
        fornecedor,
        volume_m3: parseFloat(volumeM3) || 0,
      };

      const payload = {
        empresa_id: empresaAtiva,
        subaba: subabaAtiva,
        titulo: titulo || categoria || subabaAtiva,
        categoria,
        descricao,
        valor: liquido > 0 && subabaAtiva === "funcionarios" ? liquido : numValor,
        data,
        status,
        autex: autex || null,
        detalhes: detalhesPayload,
      };

      if (editandoId) {
        const { error } = await supabase.from("financeiro_lancamentos" as any).update(payload).eq("id", editandoId);
        if (error) throw error;
        toast.success("Lançamento atualizado com sucesso!");
      } else {
        const { error } = await supabase.from("financeiro_lancamentos" as any).insert(payload);
        if (error) throw error;
        toast.success("Novo lançamento financeiro registrado!");
      }
      setModalAberto(false);
      void carregar();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao salvar lançamento financeiro");
    }
    setBusy(false);
  }

  async function excluir(id: string) {
    if (!confirm("Excluir este lançamento financeiro?")) return;
    try {
      const { error } = await supabase.from("financeiro_lancamentos" as any).delete().eq("id", id);
      if (error) throw error;
      toast.success("Lançamento excluído.");
      void carregar();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao excluir");
    }
  }

  async function marcarPago(item: LancamentoFinanceiro) {
    try {
      const novaData = new Date().toISOString().split("T")[0];
      const dProx = new Date();
      dProx.setDate(dProx.getDate() + 15);
      const proxStr = dProx.toISOString().split("T")[0];

      const novoDetalhes = {
        ...(item.detalhes || {}),
        ultima_data_pagamento: novaData,
        proxima_data_pagamento: proxStr,
      };

      const { error } = await supabase.from("financeiro_lancamentos" as any).update({
        status: "pago",
        data: novaData,
        detalhes: novoDetalhes
      }).eq("id", item.id);

      if (error) throw error;
      toast.success("Quinzena marcada como paga! Próximo ciclo agendado para daqui a 15 dias.");
      void carregar();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao atualizar pagamento");
    }
  }

  // Filtragem
  const filtrados = lancamentos.filter((t) => {
    if (subabaAtiva && t.subaba !== subabaAtiva) return false;
    if (mesAno && !t.data.startsWith(mesAno)) return false;
    if (filtroStatus !== "todos" && t.status !== filtroStatus) return false;
    if (busca) {
      const b = busca.toLowerCase();
      const match = t.titulo.toLowerCase().includes(b) ||
                    (t.categoria && t.categoria.toLowerCase().includes(b)) ||
                    (t.descricao && t.descricao.toLowerCase().includes(b)) ||
                    (t.detalhes?.fornecedor && t.detalhes.fornecedor.toLowerCase().includes(b));
      if (!match) return false;
    }
    if (quinzena !== "todas" && quinzena !== "mes") {
      const dia = parseInt((t.data || "").split("-")[2] || "1", 10) || 1;
      if (quinzena === "1" && dia > 15) return false;
      if (quinzena === "2" && dia <= 15) return false;
    }
    return true;
  });

  // Totais para Cards
  const totalFolha = lancamentos.filter(t => t.subaba === "funcionarios" && (!mesAno || t.data.startsWith(mesAno))).reduce((acc, t) => acc + Number(t.valor), 0);
  const totalManejos = lancamentos.filter(t => t.subaba === "manejos" && (!mesAno || t.data.startsWith(mesAno))).reduce((acc, t) => acc + Number(t.valor), 0);
  const totalInsumosDespesas = lancamentos.filter(t => (t.subaba === "insumos" || t.subaba === "despesas") && (!mesAno || t.data.startsWith(mesAno))).reduce((acc, t) => acc + Number(t.valor), 0);
  const totalExploracao = lancamentos.filter(t => t.subaba === "exploracao" && (!mesAno || t.data.startsWith(mesAno))).reduce((acc, t) => acc + Number(t.valor), 0);
  const custoTotalConsolidado = totalFolha + totalManejos + totalInsumosDespesas + totalExploracao;

  // Alertas Quinzenais de Funcionários
  const hojeStr = new Date().toISOString().split("T")[0];
  const hojeDate = new Date(hojeStr || new Date());

  const alertasFuncionarios = lancamentos.filter(t => t.subaba === "funcionarios" && t.status === "pendente" && t.detalhes?.proxima_data_pagamento).map(t => {
    const prox = t.detalhes.proxima_data_pagamento!;
    const dProx = new Date(prox);
    const diffDays = Math.ceil((dProx.getTime() - hojeDate.getTime()) / (1000 * 60 * 60 * 24));
    return { item: t, diffDays, prox };
  });

  function exportarCSV() {
    if (filtrados.length === 0) {
      toast.error("Nenhum lançamento para exportar.");
      return;
    }
    const headers = ["ID", "Subaba", "Título", "Categoria", "Descrição", "Valor (R$)", "Data", "Status", "Fornecedor"];
    const rows = filtrados.map(t => [
      t.id,
      t.subaba,
      `"${t.titulo}"`,
      `"${t.categoria || ""}"`,
      `"${t.descricao || ""}"`,
      t.valor,
      t.data,
      t.status,
      `"${t.detalhes?.fornecedor || ""}"`
    ]);
    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map(e => e.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `relatorio_financeiro_${subabaAtiva}_${mesAno}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success("Relatório CSV exportado com sucesso!");
  }

  const permitido = papel === "superadmin" || papel === "admin_empresa" || papel === "gerente_escritorio" || isSuperAdmin;
  if (!permitido) {
    return (
      <div role="alert" className="rounded-xl border p-8 text-center space-y-3">
        <DollarSign className="size-12 mx-auto text-muted-foreground" />
        <h2 className="text-2xl font-bold uppercase">Acesso Restrito ao Módulo Financeiro</h2>
        <p className="text-sm text-muted-foreground max-w-md mx-auto">
          Apenas Administradores e Gerentes de Escritório possuem permissão para acessar os registros e folha financeira.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-12">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold uppercase flex items-center gap-2">
            <DollarSign className="size-8 text-primary" /> Módulo Financeiro
          </h1>
          <p className="text-sm text-muted-foreground">
            Folha quinzenal, encargos, custos de manejo, insumos, despesas e exploração florestal.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={exportarCSV}>
            <Download className="size-4 mr-1" /> Exportar CSV
          </Button>
        </div>
      </div>

      {/* Alertas Quinzenais de Funcionários */}
      {alertasFuncionarios.length > 0 && (
        <div className="space-y-2">
          {alertasFuncionarios.map(({ item, diffDays, prox }, idx) => {
            const atrasado = diffDays < 0;
            const hoje = diffDays === 0;
            const proximo = diffDays > 0 && diffDays <= 3;
            if (!atrasado && !hoje && !proximo) return null;
            return (
              <div
                key={idx}
                className={`p-3 rounded-lg border flex flex-wrap items-center justify-between gap-3 ${
                  atrasado ? "bg-red-500/10 border-red-500/30 text-red-700 dark:text-red-300" :
                  hoje ? "bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-300" :
                  "bg-yellow-500/10 border-yellow-500/30 text-yellow-700 dark:text-yellow-300"
                }`}
              >
                <div className="flex items-center gap-2 text-sm font-medium">
                  <AlertTriangle className="size-5 shrink-0" />
                  <span>
                    <strong>{item.titulo}</strong>: Pagamento quinzenal {
                      atrasado ? `ATRASADO por ${Math.abs(diffDays)} dia(s)! (Vencia em ${prox.split("-").reverse().join("/")})` :
                      hoje ? "vence HOJE!" :
                      `vence em ${diffDays} dia(s) (${prox.split("-").reverse().join("/")}).`
                    }
                  </span>
                </div>
                <Button size="sm" variant={atrasado ? "destructive" : "default"} onClick={() => marcarPago(item)}>
                  <CheckCircle2 className="size-4 mr-1" /> Marcar Quinzena como Paga
                </Button>
              </div>
            );
          })}
        </div>
      )}

      {/* 4 Cards de Resumo Rápido + Custo Total */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium uppercase">Folha & Encargos</CardTitle>
            <Users className="size-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-xl font-bold text-primary">
              R$ {totalFolha.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
            </div>
            <p className="text-[11px] text-muted-foreground mt-1">Salários líquidos, INSS e FGTS (8%)</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium uppercase">Custos de Manejos</CardTitle>
            <TreePine className="size-4 text-emerald-600" />
          </CardHeader>
          <CardContent>
            <div className="text-xl font-bold text-emerald-600">
              R$ {totalManejos.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
            </div>
            <p className="text-[11px] text-muted-foreground mt-1">Inventário, corte, arraste e romaneio</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium uppercase">Insumos & Despesas</CardTitle>
            <Receipt className="size-4 text-amber-600" />
          </CardHeader>
          <CardContent>
            <div className="text-xl font-bold text-amber-600">
              R$ {totalInsumosDespesas.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
            </div>
            <p className="text-[11px] text-muted-foreground mt-1">Diesel, manutenção, EPIs e escritório</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium uppercase">Exploração</CardTitle>
            <Truck className="size-4 text-blue-600" />
          </CardHeader>
          <CardContent>
            <div className="text-xl font-bold text-blue-600">
              R$ {totalExploracao.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
            </div>
            <p className="text-[11px] text-muted-foreground mt-1">Fretes, horas-máquina e estradas</p>
          </CardContent>
        </Card>
        <Card className="bg-primary/5 border-primary/20">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-bold uppercase text-primary">Custo Consolidado</CardTitle>
            <Wallet className="size-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-xl font-bold text-primary">
              R$ {custoTotalConsolidado.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
            </div>
            <p className="text-[11px] text-muted-foreground mt-1">Total geral no período</p>
          </CardContent>
        </Card>
      </div>

      {/* Filtros Rápidos */}
      <div className="bg-card border rounded-xl p-4 flex flex-wrap items-center gap-3">
        <div>
          <Label className="text-xs">Mês / Ano</Label>
          <Input
            type="month"
            value={mesAno}
            onChange={(e) => setMesAno(e.target.value)}
            className="h-9 w-40"
          />
        </div>
        <div>
          <Label className="text-xs">Quinzena</Label>
          <select
            value={quinzena}
            onChange={(e) => setQuinzena(e.target.value as any)}
            className="h-9 rounded-md border bg-background px-3 text-xs"
          >
            <option value="mes">Mês Completo</option>
            <option value="1">1ª Quinzena (1 a 15)</option>
            <option value="2">2ª Quinzena (16 a 31)</option>
            <option value="todas">Todas</option>
          </select>
        </div>
        <div>
          <Label className="text-xs">Status</Label>
          <select
            value={filtroStatus}
            onChange={(e) => setFiltroStatus(e.target.value as any)}
            className="h-9 rounded-md border bg-background px-3 text-xs"
          >
            <option value="todos">Todos os Status</option>
            <option value="pendente">Pendentes</option>
            <option value="pago">Pagos</option>
          </select>
        </div>
        <div className="flex-1 min-w-48">
          <Label className="text-xs">Busca Rápida</Label>
          <Input
            placeholder="Filtrar por nome, fornecedor ou descrição..."
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            className="h-9"
          />
        </div>
      </div>

      {/* 5 Sub-abas Internas */}
      <div className="flex flex-wrap gap-2 border-b pb-3">
        <Button
          variant={subabaAtiva === "funcionarios" ? "default" : "outline"}
          size="sm"
          onClick={() => setSubabaAtiva("funcionarios")}
          className="gap-1.5"
        >
          <Users className="size-4" /> Funcionários (Folha & Encargos)
        </Button>
        <Button
          variant={subabaAtiva === "manejos" ? "default" : "outline"}
          size="sm"
          onClick={() => setSubabaAtiva("manejos")}
          className="gap-1.5"
        >
          <TreePine className="size-4" /> Manejos
        </Button>
        <Button
          variant={subabaAtiva === "insumos" ? "default" : "outline"}
          size="sm"
          onClick={() => setSubabaAtiva("insumos")}
          className="gap-1.5"
        >
          <Receipt className="size-4" /> Insumos
        </Button>
        <Button
          variant={subabaAtiva === "despesas" ? "default" : "outline"}
          size="sm"
          onClick={() => setSubabaAtiva("despesas")}
          className="gap-1.5"
        >
          <Wrench className="size-4" /> Despesas
        </Button>
        <Button
          variant={subabaAtiva === "exploracao" ? "default" : "outline"}
          size="sm"
          onClick={() => setSubabaAtiva("exploracao")}
          className="gap-1.5"
        >
          <Truck className="size-4" /> Exploração
        </Button>
      </div>

      {/* Header da Sub-aba com Botão + Novo Lançamento */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold capitalize">
          {subabaAtiva === "funcionarios" && "Folha de Funcionários & Encargos (Quinzenal)"}
          {subabaAtiva === "manejos" && "Custos de Atividades de Manejo Florestal"}
          {subabaAtiva === "insumos" && "Compras de Insumos Operacionais"}
          {subabaAtiva === "despesas" && "Despesas Administrativas & Gerais"}
          {subabaAtiva === "exploracao" && "Custos de Exploração & Transporte de Toras"}
        </h2>
        <Button onClick={abrirNovo} className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold gap-1.5">
          <Plus className="size-4" /> + Novo Lançamento
        </Button>
      </div>

      {/* Lista / Tabela de Lançamentos */}
      <div className="bg-card border rounded-xl divide-y">
        {loading ? (
          <div className="p-8 text-center text-sm text-muted-foreground">Carregando registros financeiros…</div>
        ) : filtrados.length === 0 ? (
          <div className="p-8 text-center text-sm text-muted-foreground">
            Nenhum lançamento encontrado nesta categoria para o período selecionado.
          </div>
        ) : (
          filtrados.map((item) => (
            <div key={item.id} className="p-4 flex flex-wrap items-center justify-between gap-4">
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className={`px-2 py-0.5 rounded text-xs font-semibold uppercase ${
                    item.status === "pago" ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200" : "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200"
                  }`}>
                    {item.status}
                  </span>
                  <span className="font-semibold text-base">{item.titulo}</span>
                  {item.categoria && <span className="text-xs bg-muted px-2 py-0.5 rounded">{item.categoria}</span>}
                  <span className="text-xs text-muted-foreground">· {item.data.split("-").reverse().join("/")}</span>
                </div>
                {item.descricao && <p className="text-sm text-muted-foreground">{item.descricao}</p>}

                {/* Detalhes específicos por sub-aba */}
                {item.subaba === "funcionarios" && item.detalhes && (
                  <div className="text-xs text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 pt-1">
                    <span>Salário Base: R$ {Number(item.detalhes.salario_base || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</span>
                    <span>INSS: R$ {Number(item.detalhes.inss || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</span>
                    <span>FGTS (8%): R$ {Number(item.detalhes.fgts || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</span>
                    <span>Líquido: <strong>R$ {Number(item.valor || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</strong></span>
                    {item.detalhes.proxima_data_pagamento && (
                      <span className="text-primary font-medium">Próx. Quinzena: {item.detalhes.proxima_data_pagamento.split("-").reverse().join("/")}</span>
                    )}
                  </div>
                )}
                {item.subaba === "insumos" && item.detalhes && (
                  <div className="text-xs text-muted-foreground flex flex-wrap gap-x-4 pt-1">
                    <span>Qtd: {item.detalhes.quantidade}</span>
                    <span>Valor Unit.: R$ {Number(item.detalhes.valor_unitario || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</span>
                    {item.detalhes.fornecedor && <span>Fornecedor: {item.detalhes.fornecedor}</span>}
                  </div>
                )}
                {item.subaba === "exploracao" && item.detalhes?.volume_m3 ? (
                  <div className="text-xs text-muted-foreground pt-1">
                    Volume Explorado: {item.detalhes.volume_m3} m³ (Custo Médio: R$ {(Number(item.valor) / Number(item.detalhes.volume_m3)).toFixed(2)} / m³)
                  </div>
                ) : null}
              </div>

              <div className="flex items-center gap-3">
                <span className="font-bold text-lg text-primary">
                  R$ {Number(item.valor).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                </span>
                {item.subaba === "funcionarios" && item.status === "pendente" && (
                  <Button size="sm" variant="outline" onClick={() => marcarPago(item)} className="text-xs">
                    Pagar Quinzena
                  </Button>
                )}
                <Button size="icon" variant="ghost" aria-label="Editar" onClick={() => abrirEditar(item)}>
                  <Edit3 className="size-4" />
                </Button>
                <Button size="icon" variant="ghost" aria-label="Excluir" onClick={() => excluir(item.id)}>
                  <Trash2 className="size-4 text-destructive" />
                </Button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Modal / Dialog Novo / Editar */}
      {modalAberto && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-card border rounded-xl max-w-lg w-full p-6 space-y-4 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="text-lg font-bold">
                {editandoId ? "Editar Lançamento" : `Novo Lançamento — ${subabaAtiva.toUpperCase()}`}
              </h3>
              <Button variant="ghost" size="sm" onClick={() => setModalAberto(false)}>✕</Button>
            </div>

            <form onSubmit={salvar} className="space-y-4">
              {subabaAtiva === "funcionarios" && (
                <>
                  <div>
                    <Label className="text-xs">Nome do Funcionário / Cargo</Label>
                    <Input
                      value={titulo}
                      onChange={(e) => setTitulo(e.target.value)}
                      placeholder="Ex.: João da Silva (Tratorista)"
                      required
                      className="h-10"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label className="text-xs">Salário Base (R$)</Label>
                      <Input
                        type="number"
                        step="0.01"
                        value={salarioBase}
                        onChange={(e) => setSalarioBase(e.target.value)}
                        placeholder="0,00"
                        required
                        className="h-10"
                      />
                    </div>
                    <div>
                      <Label className="text-xs">Adicionais / Produção (R$)</Label>
                      <Input
                        type="number"
                        step="0.01"
                        value={adicionais}
                        onChange={(e) => setAdicionais(e.target.value)}
                        placeholder="0,00"
                        className="h-10"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label className="text-xs">Outros Descontos (vales/faltas)</Label>
                      <Input
                        type="number"
                        step="0.01"
                        value={descontos}
                        onChange={(e) => setDescontos(e.target.value)}
                        placeholder="0,00"
                        className="h-10"
                      />
                    </div>
                    <div>
                      <Label className="text-xs">Dias Trabalhados</Label>
                      <Input
                        type="number"
                        value={diasTrabalhados}
                        onChange={(e) => setDiasTrabalhados(e.target.value)}
                        className="h-10"
                      />
                    </div>
                  </div>
                  {salarioBase && (
                    <div className="rounded-lg bg-muted p-3 text-xs space-y-1">
                      <div>INSS calculado (progressivo): <strong>R$ {calcularINSS(parseFloat(salarioBase) || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</strong></div>
                      <div>FGTS (8% provisão empresa): <strong>R$ {Math.round((parseFloat(salarioBase) || 0) * 0.08 * 100 / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</strong></div>
                      <div>Valor Líquido Quinzenal/Mensal: <strong className="text-primary text-sm">R$ {parseFloat(valor || "0").toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</strong></div>
                    </div>
                  )}
                </>
              )}

              {subabaAtiva === "insumos" && (
                <>
                  <div>
                    <Label className="text-xs">Insumo (Ex.: Óleo Diesel, Correia, Sabre)</Label>
                    <Input
                      value={titulo}
                      onChange={(e) => setTitulo(e.target.value)}
                      placeholder="Ex.: Óleo Diesel S10"
                      required
                      className="h-10"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label className="text-xs">Quantidade</Label>
                      <Input
                        type="number"
                        step="0.01"
                        value={quantidade}
                        onChange={(e) => setQuantidade(e.target.value)}
                        required
                        className="h-10"
                      />
                    </div>
                    <div>
                      <Label className="text-xs">Valor Unitário (R$)</Label>
                      <Input
                        type="number"
                        step="0.01"
                        value={valorUnitario}
                        onChange={(e) => setValorUnitario(e.target.value)}
                        placeholder="0,00"
                        required
                        className="h-10"
                      />
                    </div>
                  </div>
                  <div>
                    <Label className="text-xs">Fornecedor</Label>
                    <Input
                      value={fornecedor}
                      onChange={(e) => setFornecedor(e.target.value)}
                      placeholder="Nome do posto / fornecedor"
                      className="h-10"
                    />
                  </div>
                </>
              )}

              {subabaAtiva !== "funcionarios" && subabaAtiva !== "insumos" && (
                <>
                  <div>
                    <Label className="text-xs">Título / Descrição Principal</Label>
                    <Input
                      value={titulo}
                      onChange={(e) => setTitulo(e.target.value)}
                      placeholder={subabaAtiva === "manejos" ? "Ex.: Corte e Arraste Autex 01" : subabaAtiva === "despesas" ? "Ex.: Conta de Energia Escritório" : "Ex.: Frete de Toras Fazenda"}
                      required
                      className="h-10"
                    />
                  </div>
                  <div>
                    <Label className="text-xs">Categoria</Label>
                    <Input
                      value={categoria}
                      onChange={(e) => setCategoria(e.target.value)}
                      placeholder="Ex.: Operacional, Tributos, Manutenção"
                      required
                      className="h-10"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label className="text-xs">Valor Total (R$)</Label>
                      <Input
                        type="number"
                        step="0.01"
                        value={valor}
                        onChange={(e) => setValor(e.target.value)}
                        placeholder="0,00"
                        required
                        className="h-10"
                      />
                    </div>
                    {subabaAtiva === "exploracao" && (
                      <div>
                        <Label className="text-xs">Volume (m³) opcional</Label>
                        <Input
                          type="number"
                          step="0.01"
                          value={volumeM3}
                          onChange={(e) => setVolumeM3(e.target.value)}
                          placeholder="0.00"
                          className="h-10"
                        />
                      </div>
                    )}
                  </div>
                </>
              )}

              <div>
                <Label className="text-xs">Vínculo AUTEX (opcional)</Label>
                <Input
                  value={autex}
                  onChange={(e) => setAutex(e.target.value)}
                  placeholder="Ex.: AUTEX-2026/01"
                  className="h-10"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-xs">Data</Label>
                  <Input
                    type="date"
                    value={data}
                    onChange={(e) => setData(e.target.value)}
                    required
                    className="h-10"
                  />
                </div>
                <div>
                  <Label className="text-xs">Status</Label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as any)}
                    className="w-full h-10 rounded-md border bg-background px-3 text-sm"
                  >
                    <option value="pendente">Pendente</option>
                    <option value="pago">Pago</option>
                  </select>
                </div>
              </div>

              <div>
                <Label className="text-xs">Detalhes / Observações</Label>
                <Input
                  value={descricao}
                  onChange={(e) => setDescricao(e.target.value)}
                  placeholder="Informações adicionais do lançamento"
                  className="h-10"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t">
                <Button type="button" variant="outline" onClick={() => setModalAberto(false)}>Cancelar</Button>
                <Button type="submit" disabled={busy}>Salvar Lançamento</Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
