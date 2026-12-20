import { comCache } from "@/lib/offline/cache";
import { redeDisponivel } from "@/lib/offline/conexao";
import { PagamentosFolha } from "@/components/PagamentosFolha";
import { ReceitasEncargosFinanceiros } from "@/components/ReceitasEncargosFinanceiros";
import { ClientesFinanceiros } from "@/components/ClientesFinanceiros";
import { ProvisoesFinanceiras } from "@/components/ProvisoesFinanceiras";
import { colaboradoresProvisao } from "@/lib/provisoes-dados";
import { fechamentoDuplicado } from "@/lib/duplicidade-fechamento";
import { estimarEncargosFolha, type VinculoFolha } from "@/lib/estimativa-folha";
import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { calcularFaltasGerenciais } from "@/lib/faltas-gerenciais";
import type { PresencaFechamento } from "@/lib/fechamento-gerencial";
import { listarPresencasPendentesEmpresa } from "@/lib/campo-local";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { toast } from "sonner";
import {
  DollarSign,
  Plus,
  TrendingUp,
  TrendingDown,
  Wallet,
  Trash2,
  Edit3,
  Users,
  TreePine,
  Wrench,
  Receipt,
  Truck,
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileText,
  Download,
  CalendarCheck,
  Printer,
  UserX,
} from "lucide-react";
import { getEmpresaAtiva } from "@/lib/empresa";
import { empresaDaOperacao } from "@/lib/cadastros-empresa";
import { sincronizarColaboradoresFinanceiros, type ColaboradorLocal } from "@/lib/campo-local";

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
    vinculo?: VinculoFolha;
    dsr_habilitado?: boolean;
    inss?: number;
    fgts?: number;
    descontos?: number;
    adicionais?: number;
    valor_liquido?: number;
    cargo?: string;
    cpf?: string;
    email?: string;
    pix?: string;
    vestuario?: string;
    calcado?: string;
    data_admissao?: string;
    data_nascimento?: string;
    dia_quinzena?: string;
    dia_pagamento?: string;
    status?: "ativo" | "demitido";
    tipo_registro?: "cadastro" | "folha";
    colaborador_id?: string;
    data_demissao?: string;
    tipo_demissao?: string;
    motivo_demissao?: string;
    faltas_injustificadas?: number;
    desconto_faltas_dsr?: number;
    desconto_faltas?: number;
    desconto_dsr?: number;
    presenca_diaria?: Record<string, "presente" | "meio_dia" | "falta" | "falta_justificada">;
    quantidade?: number;
    valor_unitario?: number;
    fornecedor?: string;
    volume_m3?: number;
  };
  criado_em: string;
}

export function FinanceiroPagina() {
  const { session, empresaId, isSuperAdmin, papel } = useAuth();
  const somenteLeitura = papel === "gerente_escritorio";
  const empresa = empresaDaOperacao(isSuperAdmin, empresaId, getEmpresaAtiva());
  const [lancamentos, setLancamentos] = useState<LancamentoFinanceiro[]>([]);
  const [loading, setLoading] = useState(true);
  const consultaFinanceiro = useRef(0);
  const [avisoFinanceiro, setAvisoFinanceiro] = useState("");

  const [subabaAtiva, setSubabaAtiva] = useState<
    | "funcionarios"
    | "manejos"
    | "insumos"
    | "despesas"
    | "exploracao"
    | "relatorio_mensal"
    | "provisoes"
    | "receitas"
    | "encargos"
    | "clientes"
  >("funcionarios");

  // Filtros
  const [mesAno, setMesAno] = useState(new Date().toISOString().slice(0, 7));
  const [filtroStatus, setFiltroStatus] = useState<"todos" | "pendente" | "pago">("todos");
  const [filtroColabStatus, setFiltroColabStatus] = useState<"ativo" | "demitido" | "todos">(
    "ativo",
  );
  const [busca, setBusca] = useState("");

  // Modais
  const [modalAberto, setModalAberto] = useState(false);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [modoCadastroColaborador, setModoCadastroColaborador] = useState(false);
  const [busy, setBusy] = useState(false);

  const [pagamentosItem, setPagamentosItem] = useState<LancamentoFinanceiro | null>(null);
  const [reciboAberto, setReciboAberto] = useState(false);
  const [reciboHistoricoPronto, setReciboHistoricoPronto] = useState(false);
  const [funcionarioRecibo, setFuncionarioRecibo] = useState<LancamentoFinanceiro | null>(null);

  const [demissaoAberto, setDemissaoAberto] = useState(false);
  const [funcionarioDemissao, setFuncionarioDemissao] = useState<LancamentoFinanceiro | null>(null);
  const [dataDemissao, setDataDemissao] = useState(new Date().toISOString().slice(0, 10));
  const [tipoDemissao, setTipoDemissao] = useState("Sem justa causa");
  const [motivoDemissao, setMotivoDemissao] = useState("");

  // Form campos gerais
  const [titulo, setTitulo] = useState("");
  const [categoria, setCategoria] = useState("");
  const [descricao, setDescricao] = useState("");
  const [valor, setValor] = useState("");
  const [data, setData] = useState(new Date().toISOString().slice(0, 10));
  const [status, setStatus] = useState<"pendente" | "pago">("pendente");
  const [autex, setAutex] = useState("");

  // Detalhes Colaboradores
  const [salarioBase, setSalarioBase] = useState("");
  const [cargoFunc, setCargoFunc] = useState("Cortador");
  const [cpfFunc, setCpfFunc] = useState("");
  const [emailFunc, setEmailFunc] = useState("");
  const [pixFunc, setPixFunc] = useState("");
  const [vestuarioFunc, setVestuarioFunc] = useState("M");
  const [calcadoFunc, setCalcadoFunc] = useState("42");
  const [admissaoFunc, setAdmissaoFunc] = useState(new Date().toISOString().slice(0, 10));
  const [nascimentoFunc, setNascimentoFunc] = useState("");
  const [diaQuinzena, setDiaQuinzena] = useState("15");
  const [diaPagamento, setDiaPagamento] = useState("30");
  const [descontos, setDescontos] = useState("0");
  const [adicionais, setAdicionais] = useState("0");
  const [colaboradorFolha, setColaboradorFolha] = useState("");
  const [dsrHabilitado, setDsrHabilitado] = useState(true);
  const [chavePresencas, setChavePresencas] = useState("");
  const [presencasFolha, setPresencasFolha] = useState<PresencaFechamento[]>([]);
  const [estadoPresencas, setEstadoPresencas] = useState("Selecione um colaborador.");
  const [vinculoFolha, setVinculoFolha] = useState<VinculoFolha>("nao_informado");

  // Detalhes Insumos
  const [quantidade, setQuantidade] = useState("1");
  const [valorUnitario, setValorUnitario] = useState("");
  const [fornecedor, setFornecedor] = useState("");
  const [volumeM3, setVolumeM3] = useState("");

  useEffect(() => {
    if (subabaAtiva === "insumos") {
      const q = parseFloat(quantidade) || 0;
      const vu = parseFloat(valorUnitario) || 0;
      if (q > 0 && vu > 0) {
        setValor((q * vu).toFixed(2));
      }
    }
  }, [quantidade, valorUnitario, subabaAtiva]);

  useEffect(() => {
    if (
      !modalAberto ||
      modoCadastroColaborador ||
      subabaAtiva !== "funcionarios" ||
      !empresa ||
      !colaboradorFolha ||
      !session?.user.id ||
      !/^\d{4}-\d{2}-\d{2}$/.test(data)
    )
      return;
    let ativo = true;
    setChavePresencas("");
    setEstadoPresencas("Consultando presenças...");
    setPresencasFolha([]);
    const consultar = async () => {
      if (!navigator.onLine)
        throw new Error(
          "Conecte-se para conferir todas as presenças da empresa antes de calcular a folha.",
        );
      const competencia = data.slice(0, 7);
      const inicio = new Date(`${competencia}-01T12:00:00Z`);
      inicio.setUTCDate(inicio.getUTCDate() - 6);
      const fim = new Date(`${competencia}-01T12:00:00Z`);
      fim.setUTCMonth(fim.getUTCMonth() + 1);
      const registros: Record<string, unknown>[] = [];
      for (let offset = 0; ; offset += 500) {
        const { data: pagina, error } = await supabase
          .from("presencas_diarias" as "financeiro_lancamentos")
          .select("id,empresa_id,colaborador_id,data,turno,status")
          .eq("empresa_id", empresa)
          .eq("colaborador_id" as "empresa_id", colaboradorFolha)
          .gte("data", inicio.toISOString().slice(0, 10))
          .lt("data", fim.toISOString().slice(0, 10))
          .order("id", { ascending: true })
          .range(offset, offset + 499);
        if (error) throw error;
        const linhas = (pagina ?? []) as unknown as Record<string, unknown>[];
        registros.push(...linhas);
        if (linhas.length < 500) break;
      }
      const normalizarNome = (nome: string) =>
        nome
          .trim()
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .toLocaleLowerCase("pt-BR");
      const cadastro = lancamentos.find(
        (c) =>
          c.empresa_id === empresa &&
          c.detalhes?.tipo_registro === "cadastro" &&
          c.detalhes?.colaborador_id === colaboradorFolha,
      );
      if (!cadastro) throw new Error("Cadastro não encontrado na empresa ativa.");
      for (let offset = 0; ; offset += 500) {
        const { data: pagina, error } = await supabase
          .from("presencas_diarias" as "financeiro_lancamentos")
          .select("funcionario,data")
          .eq("empresa_id", empresa)
          .is("colaborador_id" as "empresa_id", null)
          .gte("data", inicio.toISOString().slice(0, 10))
          .lt("data", fim.toISOString().slice(0, 10))
          .order("id", { ascending: true })
          .range(offset, offset + 499);
        if (error) throw error;
        const linhas = (pagina ?? []) as unknown as Record<string, unknown>[];
        if (
          linhas.some(
            (r) => normalizarNome(String(r["funcionario"])) === normalizarNome(cadastro.titulo),
          )
        )
          throw new Error(
            "Há presença antiga sem identificação para este nome. Confira e vincule-a antes de fechar a folha.",
          );
        if (linhas.length < 500) break;
      }
      const locais = await listarPresencasPendentesEmpresa(empresa);
      const pendentes = locais.filter(
        (p) =>
          (p.colaboradorId === colaboradorFolha ||
            (!p.colaboradorId &&
              normalizarNome(p.funcionarioNome) === normalizarNome(cadastro.titulo))) &&
          !p.sincronizadaEm &&
          p.data >= inicio.toISOString().slice(0, 10) &&
          p.data < fim.toISOString().slice(0, 10),
      );
      if (pendentes.length)
        throw new Error(
          `${pendentes.length} presença(s) pendente(s) neste aparelho; sincronize antes de calcular.`,
        );
      if (
        registros.some(
          (r) =>
            !["presente", "meio_dia", "falta_dia_todo", "falta_justificada"].includes(
              String(r["status"]),
            ) || !["08h", "14h"].includes(String(r["turno"])),
        )
      )
        throw new Error("Há presença com status ou turno inválido; confira antes de calcular.");
      const presencas = registros.map((r): PresencaFechamento => ({
        id: String(r["id"]),
        empresaId: String(r["empresa_id"]),
        colaboradorId: String(r["colaborador_id"]),
        competencia: String(r["data"]).slice(0, 7),
        data: String(r["data"]),
        turno: r["turno"] as PresencaFechamento["turno"],
        status: r["status"] as PresencaFechamento["status"],
        sincronizada: true,
      }));
      if (ativo) {
        setPresencasFolha(presencas);
        setChavePresencas(`${empresa}:${colaboradorFolha}:${competencia}`);
        setEstadoPresencas("Presenças sincronizadas carregadas. Confira antes de fechar.");
      }
    };
    void consultar().catch((erro) => {
      if (ativo)
        setEstadoPresencas(
          erro instanceof Error ? erro.message : "Não foi possível consultar presenças.",
        );
    });
    return () => {
      ativo = false;
    };
  }, [
    modalAberto,
    modoCadastroColaborador,
    subabaAtiva,
    empresa,
    colaboradorFolha,
    session?.user.id,
    data,
    lancamentos,
  ]);

  const resumoPresenca = useMemo(() => {
    if (
      !empresa ||
      !colaboradorFolha ||
      chavePresencas !== `${empresa}:${colaboradorFolha}:${data.slice(0, 7)}`
    )
      return null;
    try {
      return calcularFaltasGerenciais({
        identidade: {
          empresaId: empresa,
          colaboradorId: colaboradorFolha,
          competencia: data.slice(0, 7),
        },
        valorDiaCentavos: Math.round(((parseFloat(salarioBase) || 0) * 100) / 30),
        presencas: presencasFolha,
        dsr: { habilitado: dsrHabilitado },
      });
    } catch {
      return null;
    }
  }, [empresa, colaboradorFolha, chavePresencas, data, salarioBase, presencasFolha, dsrHabilitado]);

  useEffect(() => {
    if (subabaAtiva !== "funcionarios" || modoCadastroColaborador) return;
    const sb = parseFloat(salarioBase) || 0;
    const encargos = estimarEncargosFolha(Math.round(sb * 100), data.slice(0, 7), vinculoFolha);
    if (encargos.inssCentavos === null || !resumoPresenca) {
      setValor("");
      return;
    }
    const liquido =
      sb +
      (parseFloat(adicionais) || 0) -
      encargos.inssCentavos / 100 -
      (parseFloat(descontos) || 0) -
      (resumoPresenca.descontoFaltasCentavos + (resumoPresenca.descontoDsrCentavos ?? 0)) / 100;
    setValor(liquido >= 0 ? liquido.toFixed(2) : "");
  }, [
    salarioBase,
    adicionais,
    descontos,
    subabaAtiva,
    modoCadastroColaborador,
    data,
    vinculoFolha,
    resumoPresenca,
  ]);

  const carregar = useCallback(async () => {
    const consulta = ++consultaFinanceiro.current;
    if (!empresa) {
      setLoading(false);
      setLancamentos([]);
      return;
    }
    setLoading(true);
    try {
      const itens = await comCache<LancamentoFinanceiro>(
        "financeiro-lancamentos",
        async () => {
          const todos: LancamentoFinanceiro[] = [];
          for (let inicio = 0; ; inicio += 500) {
            const { data: dados, error } = await supabase
              .from("financeiro_lancamentos")
              .select("*")
              .eq("empresa_id", empresa)
              .order("data", { ascending: false })
              .order("id", { ascending: true })
              .range(inicio, inicio + 499);
            if (error) throw error;
            const pagina = (dados ?? []) as unknown as LancamentoFinanceiro[];
            todos.push(...pagina);
            if (pagina.length < 500) break;
          }
          return todos;
        },
        empresa,
      );
      if (consulta !== consultaFinanceiro.current) return;
      setLancamentos(itens);
      setAvisoFinanceiro(
        redeDisponivel()
          ? ""
          : itens.length
            ? "Sem conexão: exibindo a última cópia financeira deste aparelho. Os saldos serão conferidos pelo servidor na sincronização."
            : "Sem conexão e sem cópia financeira disponível neste aparelho.",
      );
      if (itens.length) {
        const equipe = new Map<string, ColaboradorLocal>();
        const perfisCadastro = new Set<string>();
        for (const item of itens.filter((registro) => registro.subaba === "funcionarios")) {
          const nomeNormalizado = item.titulo
            .trim()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLocaleLowerCase("pt-BR");
          const chave = item.detalhes?.colaborador_id || nomeNormalizado;
          const registro: ColaboradorLocal = {
            id: `financeiro:${chave}`,
            empresaId: item.empresa_id,
            nome: item.titulo,
            funcao: item.detalhes?.cargo || "Colaborador",
            equipe: null,
            observacoes: null,
            ativo: item.detalhes?.status !== "demitido",
            origem: "financeiro",
            criadoEm: item.criado_em,
            atualizadoEm: item.criado_em,
          };
          const atual = equipe.get(chave);
          const cadastro = item.detalhes?.tipo_registro === "cadastro";
          if (!atual || (cadastro && !perfisCadastro.has(chave))) {
            equipe.set(chave, registro);
            if (cadastro) perfisCadastro.add(chave);
          }
        }
        const colaboradoresLocais = [...equipe.values()];
        try {
          if (redeDisponivel())
            await sincronizarColaboradoresFinanceiros(empresa, colaboradoresLocais);
        } catch (cacheError) {
          console.warn("Não foi possível atualizar o cache local da equipe.", cacheError);
        }
      }
    } catch (err) {
      if (consulta !== consultaFinanceiro.current) return;
      console.warn(err);
      setAvisoFinanceiro(
        "Não foi possível consultar o financeiro ou confirmar o acesso à empresa.",
      );
      setLancamentos([]);
    }
    if (consulta === consultaFinanceiro.current) setLoading(false);
  }, [empresa]);

  useEffect(() => {
    const sequencia = consultaFinanceiro;
    void carregar();
    return () => {
      sequencia.current++;
    };
  }, [carregar]);

  function abrirNovo() {
    if (somenteLeitura && subabaAtiva !== "despesas") {
      toast.error("Seu cargo pode lançar despesas e cadastrar colaboradores.");
      return;
    }
    setEditandoId(null);
    setColaboradorFolha("");
    setDsrHabilitado(true);
    setModoCadastroColaborador(false);
    setTitulo(subabaAtiva === "funcionarios" ? "Colaborador / Salário" : "");
    setCategoria(
      subabaAtiva === "funcionarios"
        ? "Salário"
        : subabaAtiva === "manejos"
          ? "Corte e Inventário"
          : subabaAtiva === "insumos"
            ? "Óleo Diesel"
            : subabaAtiva === "despesas"
              ? "Manutenção"
              : "Frete",
    );
    setDescricao("");
    setValor("");
    setData(new Date().toISOString().slice(0, 10));
    setStatus("pendente");
    setAutex("");
    setSalarioBase("");
    setCargoFunc("Cortador");
    setCpfFunc("");
    setEmailFunc("");
    setPixFunc("");
    setVestuarioFunc("M");
    setCalcadoFunc("42");
    setAdmissaoFunc(new Date().toISOString().slice(0, 10));
    setNascimentoFunc("");
    setDiaQuinzena("15");
    setDiaPagamento("30");
    setDescontos("0");
    setAdicionais("0");
    setVinculoFolha("nao_informado");
    setQuantidade("1");
    setValorUnitario("");
    setFornecedor("");
    setVolumeM3("");
    setModalAberto(true);
  }

  function abrirCadastroColaborador() {
    setDsrHabilitado(true);
    setColaboradorFolha("");
    setSubabaAtiva("funcionarios");
    setEditandoId(null);
    setModoCadastroColaborador(true);
    setTitulo("");
    setCategoria("Cadastro de colaborador");
    setDescricao("");
    setValor("0");
    setData(new Date().toISOString().slice(0, 10));
    setStatus("pendente");
    setAutex("");
    setSalarioBase("");
    setCargoFunc("Cortador");
    setCpfFunc("");
    setEmailFunc("");
    setPixFunc("");
    setVestuarioFunc("M");
    setCalcadoFunc("42");
    setAdmissaoFunc(new Date().toISOString().slice(0, 10));
    setNascimentoFunc("");
    setDiaQuinzena("15");
    setDiaPagamento("30");
    setDescontos("0");
    setAdicionais("0");
    setVinculoFolha("nao_informado");
    setModalAberto(true);
  }

  function abrirEditar(item: LancamentoFinanceiro) {
    if (somenteLeitura) {
      toast.error("Seu cargo pode apenas consultar o Financeiro.");
      return;
    }
    setEditandoId(item.id);
    setModoCadastroColaborador(item.detalhes?.tipo_registro === "cadastro");
    setSubabaAtiva(item.subaba);
    setTitulo(item.titulo);
    setCategoria(item.categoria || "");
    setDescricao(item.descricao || "");
    setValor(item.valor.toString());
    setData(item.data);
    setStatus(item.status);
    setAutex(item.autex || "");
    setSalarioBase(item.detalhes?.salario_base?.toString() || "");
    setCargoFunc(item.detalhes?.cargo || "Cortador");
    setCpfFunc(item.detalhes?.cpf || "");
    setEmailFunc(item.detalhes?.email || "");
    setPixFunc(item.detalhes?.pix || "");
    setVestuarioFunc(item.detalhes?.vestuario || "M");
    setCalcadoFunc(item.detalhes?.calcado || "42");
    setAdmissaoFunc(item.detalhes?.data_admissao || "");
    setNascimentoFunc(item.detalhes?.data_nascimento || "");
    setDiaQuinzena(item.detalhes?.dia_quinzena || "15");
    setDiaPagamento(item.detalhes?.dia_pagamento || "30");
    setDescontos(item.detalhes?.descontos?.toString() || "0");
    setAdicionais(item.detalhes?.adicionais?.toString() || "0");
    setVinculoFolha(item.detalhes?.vinculo ?? "nao_informado");
    setColaboradorFolha(item.detalhes?.colaborador_id ?? "");
    setDsrHabilitado(item.detalhes?.dsr_habilitado ?? true);
    setQuantidade(item.detalhes?.quantidade?.toString() || "1");
    setValorUnitario(item.detalhes?.valor_unitario?.toString() || "");
    setFornecedor(item.detalhes?.fornecedor || "");
    setVolumeM3(item.detalhes?.volume_m3?.toString() || "");
    setModalAberto(true);
  }

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    if (
      somenteLeitura &&
      !modoCadastroColaborador &&
      (subabaAtiva !== "despesas" || !!editandoId)
    ) {
      toast.error("Seu cargo pode lançar despesas e cadastrar colaboradores.");
      return;
    }
    if (!empresa) {
      toast.error("Selecione uma empresa.");
      return;
    }
    if (subabaAtiva === "funcionarios" && !modoCadastroColaborador) {
      const base = parseFloat(salarioBase) || 0;
      const encargos = estimarEncargosFolha(Math.round(base * 100), data.slice(0, 7), vinculoFolha);
      if (encargos.inssCentavos === null) {
        toast.error(
          "Informe vínculo CLT ou aprendiz e uma competência com tabela de INSS disponível. Outros vínculos exigem conferência manual.",
        );
        return;
      }
      if (!resumoPresenca) {
        toast.error("Confira o colaborador e a sincronização das presenças antes de calcular.");
        return;
      }
      if (
        fechamentoDuplicado(lancamentos, empresa, colaboradorFolha, data.slice(0, 7), editandoId)
      ) {
        toast.error(
          "Já existe fechamento para este colaborador e competência; consulte o histórico.",
        );
        return;
      }
    }
    const numValor = parseFloat(valor);
    if (isNaN(numValor) || numValor < 0) {
      toast.error("Informe um valor válido.");
      return;
    }
    if (modoCadastroColaborador && titulo.trim().length < 2) {
      toast.error("Informe o nome completo do colaborador.");
      return;
    }
    if (modoCadastroColaborador) {
      const cpfNovo = cpfFunc.replace(/\D/g, "");
      const nomeNovo = titulo
        .trim()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLocaleLowerCase("pt-BR");
      const duplicado = lancamentos.find((item) => {
        if (
          item.subaba !== "funcionarios" ||
          item.id === editandoId ||
          item.detalhes?.tipo_registro !== "cadastro"
        )
          return false;
        const cpfExistente = (item.detalhes?.cpf ?? "").replace(/\D/g, "");
        const nomeExistente = item.titulo
          .trim()
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .toLocaleLowerCase("pt-BR");
        return (cpfNovo.length >= 11 && cpfNovo === cpfExistente) || nomeNovo === nomeExistente;
      });
      if (duplicado) {
        toast.error(
          "Já existe um colaborador com esse CPF ou nome nesta empresa. Confira a lista e edite o registro existente para evitar duplicidade.",
        );
        return;
      }
    }
    setBusy(true);
    try {
      const anterior = editandoId ? lancamentos.find((item) => item.id === editandoId) : undefined;
      const sb = parseFloat(salarioBase) || 0;
      const encargos = estimarEncargosFolha(Math.round(sb * 100), data.slice(0, 7), vinculoFolha);
      const inssCalc = encargos.inssCentavos === null ? undefined : encargos.inssCentavos / 100;
      const fgtsCalc = encargos.fgtsCentavos === null ? undefined : encargos.fgtsCentavos / 100;
      const ad = parseFloat(adicionais) || 0;
      const desc = parseFloat(descontos) || 0;
      const faltas = resumoPresenca ? resumoPresenca.meiosDias / 2 : 0;
      const descontoFaltasDsr = resumoPresenca
        ? (resumoPresenca.descontoFaltasCentavos + (resumoPresenca.descontoDsrCentavos ?? 0)) / 100
        : 0;
      const liquido =
        sb > 0 && inssCalc !== undefined ? sb + ad - inssCalc - desc - descontoFaltasDsr : numValor;

      const payload = {
        empresa_id: empresa,
        subaba: subabaAtiva === "relatorio_mensal" ? "funcionarios" : subabaAtiva,
        titulo: titulo.trim() || (subabaAtiva === "funcionarios" ? "Colaborador" : "Lançamento"),
        categoria: modoCadastroColaborador
          ? "Cadastro de colaborador"
          : categoria.trim() || "Geral",
        descricao: descricao.trim(),
        valor: modoCadastroColaborador ? 0 : liquido,
        data: modoCadastroColaborador ? admissaoFunc || data : data,
        status: modoCadastroColaborador ? ("pendente" as const) : status,
        autex: autex.trim() || null,
        detalhes:
          subabaAtiva === "funcionarios"
            ? {
                ...(anterior?.detalhes ?? {}),
                salario_base: sb,
                vinculo: vinculoFolha,
                dsr_habilitado: dsrHabilitado,
                inss: inssCalc ?? anterior?.detalhes?.inss,
                fgts: fgtsCalc ?? anterior?.detalhes?.fgts,
                descontos: desc,
                adicionais: ad,
                valor_liquido: liquido,
                cargo: cargoFunc,
                cpf: cpfFunc.trim(),
                email: emailFunc.trim(),
                pix: pixFunc.trim(),
                vestuario: vestuarioFunc,
                calcado: calcadoFunc,
                data_admissao: admissaoFunc,
                data_nascimento: nascimentoFunc,
                dia_quinzena: diaQuinzena,
                dia_pagamento: diaPagamento,
                status: anterior?.detalhes?.status ?? "ativo",
                tipo_registro: modoCadastroColaborador
                  ? ("cadastro" as const)
                  : (anterior?.detalhes?.tipo_registro ?? ("folha" as const)),
                colaborador_id: modoCadastroColaborador
                  ? (anterior?.detalhes?.colaborador_id ?? crypto.randomUUID())
                  : colaboradorFolha,
                faltas_injustificadas: faltas,
                desconto_faltas_dsr: descontoFaltasDsr,
                desconto_faltas: resumoPresenca
                  ? resumoPresenca.descontoFaltasCentavos / 100
                  : undefined,
                desconto_dsr: resumoPresenca
                  ? (resumoPresenca.descontoDsrCentavos ?? 0) / 100
                  : undefined,
              }
            : {
                quantidade: parseFloat(quantidade) || 1,
                valor_unitario: parseFloat(valorUnitario) || 0,
                fornecedor: fornecedor.trim(),
                volume_m3: parseFloat(volumeM3) || 0,
              },
      };

      if (editandoId) {
        const { error } = await supabase
          .from("financeiro_lancamentos")
          .update(payload)
          .eq("id", editandoId)
          .eq("empresa_id", empresa);
        if (error) throw error;
        toast.success(
          modoCadastroColaborador
            ? "Cadastro do colaborador atualizado."
            : "Lançamento atualizado com sucesso!",
        );
      } else {
        const { error } = await supabase.from("financeiro_lancamentos").insert(payload);
        if (error) throw error;
        toast.success(
          modoCadastroColaborador
            ? "Colaborador cadastrado sem gerar pagamento."
            : "Lançamento cadastrado com sucesso!",
        );
      }

      setModalAberto(false);
      void carregar();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao salvar lançamento.");
    } finally {
      setBusy(false);
    }
  }

  async function excluir(id: string) {
    if (somenteLeitura) {
      toast.error("Seu cargo pode apenas consultar o Financeiro.");
      return;
    }
    if (!empresa) return;
    if (!confirm("Tem certeza que deseja excluir este lançamento?")) return;
    const { error } = await supabase
      .from("financeiro_lancamentos")
      .delete()
      .eq("id", id)
      .eq("empresa_id", empresa);
    if (error) {
      toast.error("Erro ao excluir: " + error.message);
    } else {
      toast.success("Lançamento excluído.");
      void carregar();
    }
  }

  async function confirmarDemissao() {
    if (somenteLeitura) {
      toast.error("Seu cargo pode apenas consultar o Financeiro.");
      return;
    }
    if (!funcionarioDemissao || !empresa) return;
    const novosDetalhes = {
      ...funcionarioDemissao.detalhes,
      status: "demitido" as const,
      data_demissao: dataDemissao,
      tipo_demissao: tipoDemissao,
      motivo_demissao: motivoDemissao.trim(),
    };
    const { error } = await supabase
      .from("financeiro_lancamentos")
      .update({ detalhes: novosDetalhes })
      .eq("id", funcionarioDemissao.id)
      .eq("empresa_id", empresa);
    if (error) {
      toast.error("Erro ao registrar demissão: " + error.message);
    } else {
      toast.success("Demissão registrada com sucesso.");
      setDemissaoAberto(false);
      setFuncionarioDemissao(null);
      void carregar();
    }
  }

  // Filtragem
  const filtrados = lancamentos.filter((l) => {
    if (subabaAtiva !== "relatorio_mensal" && l.subaba !== subabaAtiva) return false;
    if (subabaAtiva === "funcionarios") {
      const st = l.detalhes?.status || "ativo";
      if (filtroColabStatus !== "todos" && st !== filtroColabStatus) return false;
    }
    const cadastro = l.detalhes?.tipo_registro === "cadastro";
    if (!cadastro && filtroStatus !== "todos" && l.status !== filtroStatus) return false;
    if (!cadastro && mesAno && !l.data.startsWith(mesAno)) return false;
    if (busca.trim()) {
      const q = busca.toLowerCase();
      return (
        l.titulo.toLowerCase().includes(q) ||
        l.categoria.toLowerCase().includes(q) ||
        l.descricao.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const totalGeral = filtrados.reduce(
    (acc, l) => acc + (l.detalhes?.tipo_registro === "cadastro" ? 0 : Number(l.valor || 0)),
    0,
  );
  const colaboradoresAtivos = lancamentos.filter(
    (l) =>
      l.subaba === "funcionarios" &&
      l.detalhes?.tipo_registro !== "cadastro" &&
      l.detalhes?.status !== "demitido",
  );
  const folhaTotalAtiva = colaboradoresAtivos.reduce(
    (acc, c) => acc + Number(c.detalhes?.salario_base || c.valor || 0),
    0,
  );

  // Provisões mensais
  const provisaoFgts = Math.round(folhaTotalAtiva * 0.08 * 100) / 100;
  const provisao13 = Math.round((folhaTotalAtiva / 12) * 100) / 100;
  const provisaoFerias = Math.round((folhaTotalAtiva / 12) * 100) / 100;
  const provisaoTercoFerias = Math.round((provisaoFerias / 3) * 100) / 100;
  const totalEncargos = provisaoFgts + provisao13 + provisaoFerias + provisaoTercoFerias;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold uppercase">Módulo Financeiro</h1>
          <p className="text-sm text-muted-foreground">
            Gestão de colaboradores, custos operacionais e relatórios mensais
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <input
            type="month"
            aria-label="Mês do relatório financeiro"
            className="h-10 rounded-md border px-3 text-sm bg-background"
            value={mesAno}
            onChange={(e) => setMesAno(e.target.value)}
          />
          <Button
            onClick={abrirNovo}
            disabled={
              subabaAtiva === "provisoes" ||
              subabaAtiva === "receitas" ||
              subabaAtiva === "encargos" ||
              subabaAtiva === "clientes" ||
              (somenteLeitura && subabaAtiva !== "despesas")
            }
            className="bg-green-600 hover:bg-green-700 text-white font-semibold"
          >
            <Plus className="size-4 mr-1.5" />{" "}
            {subabaAtiva === "funcionarios" ? "Novo lançamento de folha" : "Novo Lançamento"}
          </Button>
        </div>
      </div>

      {/* Sub-abas */}
      <div className="flex flex-wrap gap-1 bg-muted p-1 rounded-xl">
        {[
          { key: "funcionarios", label: "Colaboradores", icon: Users },
          { key: "manejos", label: "Manejos", icon: TreePine },
          { key: "insumos", label: "Insumos", icon: Wrench },
          { key: "despesas", label: "Despesas", icon: Receipt },
          { key: "exploracao", label: "Exploração", icon: Truck },
          { key: "relatorio_mensal", label: "Relatório Mensal", icon: FileText },
          { key: "receitas", label: "Receitas", icon: TrendingUp },
          { key: "clientes", label: "Clientes", icon: Users },
          { key: "encargos", label: "Impostos e encargos trabalhistas", icon: Receipt },
          { key: "provisoes", label: "13º, Férias e Acerto", icon: CalendarCheck },
        ].map((tab) => {
          const Icon = tab.icon;
          const ativo = subabaAtiva === tab.key;
          return (
            <button
              key={tab.key}
              onClick={() => setSubabaAtiva(tab.key as typeof subabaAtiva)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium transition-all ${
                ativo
                  ? "bg-background text-foreground shadow-sm font-semibold"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Icon className="size-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {subabaAtiva === "clientes" ? (
        <ClientesFinanceiros
          key={`${empresa}:${session?.user.id}:${mesAno}`}
          empresa={empresa ?? ""}
          usuario={session?.user.id ?? ""}
          mes={mesAno}
        />
      ) : subabaAtiva === "receitas" || subabaAtiva === "encargos" ? (
        <ReceitasEncargosFinanceiros
          key={`${empresa}:${session?.user.id}:${subabaAtiva}:${mesAno}`}
          empresa={empresa ?? ""}
          usuario={session?.user.id ?? ""}
          mes={mesAno}
          modo={subabaAtiva}
          somenteConsulta={somenteLeitura}
        />
      ) : subabaAtiva === "provisoes" ? (
        <ProvisoesFinanceiras
          key={`${empresa}:${session?.user.id}`}
          empresa={empresa ?? ""}
          usuario={session?.user.id ?? ""}
          colaboradores={colaboradoresProvisao(lancamentos, empresa ?? "")}
          somenteConsulta={somenteLeitura}
          dadosFinanceirosDisponiveis={!loading && !avisoFinanceiro}
        />
      ) : (
        <>
          {/* Filtros secundários */}
          <div className="bg-card border rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-wrap flex-1">
              <Input
                aria-label="Buscar lançamentos"
                placeholder="Buscar por título, categoria ou descrição…"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                className="max-w-xs h-9"
              />
              {subabaAtiva === "funcionarios" && (
                <select
                  aria-label="Status do colaborador"
                  className="h-9 rounded-md border px-3 text-sm bg-background"
                  value={filtroColabStatus}
                  onChange={(e) => setFiltroColabStatus(e.target.value as typeof filtroColabStatus)}
                >
                  <option value="ativo">Ativos</option>
                  <option value="demitido">Demitidos</option>
                  <option value="todos">Todos colaboradores</option>
                </select>
              )}
              <select
                aria-label="Status de pagamento"
                className="h-9 rounded-md border px-3 text-sm bg-background"
                value={filtroStatus}
                onChange={(e) => setFiltroStatus(e.target.value as typeof filtroStatus)}
              >
                <option value="todos">Todos os status</option>
                <option value="pendente">Pendentes</option>
                <option value="pago">Pagos</option>
              </select>
            </div>
            {subabaAtiva === "funcionarios" && (
              <Button onClick={abrirCadastroColaborador} className="min-h-10">
                <Plus className="size-4 mr-1.5" /> Cadastrar colaborador
              </Button>
            )}
            <div className="text-right text-sm font-semibold">
              Total Filtrado:{" "}
              <span className="text-primary text-base">
                R$ {totalGeral.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
              </span>
            </div>
          </div>

          {avisoFinanceiro && (
            <p role="status" className="rounded border border-amber-500 p-3 text-sm">
              {avisoFinanceiro}
            </p>
          )}
          {!empresa && (
            <p className="text-sm text-destructive">
              Selecione uma empresa no topo para gerenciar o financeiro.
            </p>
          )}

          {/* Relatório Mensal View */}
          {subabaAtiva === "relatorio_mensal" && empresa && (
            <div className="space-y-6">
              <ReceitasEncargosFinanceiros
                key={`${empresa}:${session?.user.id}:${mesAno}`}
                empresa={empresa}
                usuario={session?.user.id ?? ""}
                mes={mesAno}
                modo="relatorio"
                somenteConsulta={somenteLeitura}
              />
              <p className="text-sm font-semibold">
                Competência selecionada:{" "}
                {mesAno ? `${mesAno.slice(5, 7)}/${mesAno.slice(0, 4)}` : "todos os meses"} · altere
                no campo Mês do relatório financeiro acima.
              </p>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-medium text-muted-foreground">
                      Folha & Salários Ativos
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">
                      R$ {folhaTotalAtiva.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                    </div>
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-medium text-muted-foreground">
                      Provisão Encargos (Mês)
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold text-amber-600">
                      R$ {totalEncargos.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                    </div>
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-medium text-muted-foreground">
                      Total Despesas Lançadas
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold text-destructive">
                      R$ {totalGeral.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                    </div>
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-medium text-muted-foreground">
                      Custo Consolidado
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold text-primary">
                      R${" "}
                      {(totalGeral + totalEncargos).toLocaleString("pt-BR", {
                        minimumFractionDigits: 2,
                      })}
                    </div>
                  </CardContent>
                </Card>
              </div>

              <Card>
                <CardHeader>
                  <CardTitle className="text-lg uppercase">
                    Provisão de Encargos Trabalhistas (Estimativa Mensal)
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 text-sm">
                  <div className="flex justify-between py-1 border-b">
                    <span>FGTS Mensal (8% sobre folha)</span>
                    <strong>
                      R$ {provisaoFgts.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                    </strong>
                  </div>
                  <div className="flex justify-between py-1 border-b">
                    <span>Provisão 13º Salário (1/12 avos)</span>
                    <strong>
                      R$ {provisao13.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                    </strong>
                  </div>
                  <div className="flex justify-between py-1 border-b">
                    <span>Provisão Férias (1/12 avos)</span>
                    <strong>
                      R$ {provisaoFerias.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                    </strong>
                  </div>
                  <div className="flex justify-between py-1 border-b">
                    <span>1/3 Constitucional de Férias</span>
                    <strong>
                      R$ {provisaoTercoFerias.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                    </strong>
                  </div>
                  <div className="flex justify-between py-2 text-base font-bold text-primary">
                    <span>Total de Encargos e Provisões</span>
                    <span>
                      R$ {totalEncargos.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}

          {/* Lista de Lançamentos / Colaboradores */}
          {subabaAtiva !== "relatorio_mensal" && (
            <div className="bg-card border rounded-xl divide-y">
              {filtrados.map((item) => {
                const isColab = item.subaba === "funcionarios";
                const det = item.detalhes || {};
                const isDemitido = det.status === "demitido";
                const isCadastro = det.tipo_registro === "cadastro";
                return (
                  <div
                    key={item.id}
                    className={`p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 ${isDemitido ? "opacity-60 bg-muted/30" : ""}`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-base">{item.titulo}</span>
                        <span
                          className={`text-xs px-2 py-0.5 rounded uppercase font-semibold ${isCadastro ? "bg-blue-100 text-blue-800" : item.status === "pago" ? "bg-green-100 text-green-800" : "bg-amber-100 text-amber-800"}`}
                        >
                          {isCadastro
                            ? "Cadastro"
                            : det.tipo_registro === "folha" && item.status !== "pago"
                              ? "Ver situação"
                              : item.status}
                        </span>
                        {isDemitido && (
                          <span className="text-xs px-2 py-0.5 rounded bg-destructive/10 text-destructive font-semibold">
                            Demitido
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-muted-foreground flex flex-wrap gap-3">
                        <span>
                          Categoria: <strong>{item.categoria}</strong>
                        </span>
                        <span>
                          Data: <strong>{item.data}</strong>
                        </span>
                        {isColab && det.cargo && (
                          <span>
                            Cargo: <strong>{det.cargo}</strong>
                          </span>
                        )}
                        {isColab && det.pix && (
                          <span>
                            PIX: <strong>{det.pix}</strong>
                          </span>
                        )}
                      </div>
                      {item.descricao && <p className="text-sm">{item.descricao}</p>}
                    </div>

                    <div className="flex items-center gap-4 justify-between md:justify-end">
                      <div className="text-right">
                        {isCadastro ? (
                          <div className="text-sm font-semibold text-muted-foreground">
                            Perfil cadastral
                          </div>
                        ) : (
                          <div className="font-display text-xl font-bold text-primary">
                            R${" "}
                            {Number(item.valor).toLocaleString("pt-BR", {
                              minimumFractionDigits: 2,
                            })}
                          </div>
                        )}
                        {isColab && !isCadastro && det.salario_base && (
                          <div className="text-xs text-muted-foreground">
                            Base: R${" "}
                            {Number(det.salario_base).toLocaleString("pt-BR", {
                              minimumFractionDigits: 2,
                            })}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-1">
                        {isColab && !isDemitido && (
                          <>
                            {!isCadastro && det.tipo_registro === "folha" && det.colaborador_id && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => setPagamentosItem(item)}
                              >
                                Pagamentos
                              </Button>
                            )}
                            {!isCadastro && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  setReciboHistoricoPronto(false);
                                  setFuncionarioRecibo(item);
                                  setReciboAberto(true);
                                }}
                              >
                                <Printer className="size-4 mr-1" /> Recibo
                              </Button>
                            )}
                            <Button
                              size="sm"
                              variant="outline"
                              className="text-destructive hover:bg-destructive/10"
                              onClick={() => {
                                setFuncionarioDemissao(item);
                                setDataDemissao(new Date().toISOString().slice(0, 10));
                                setDemissaoAberto(true);
                              }}
                            >
                              <UserX className="size-4" />
                            </Button>
                          </>
                        )}
                        <Button size="icon" variant="ghost" onClick={() => abrirEditar(item)}>
                          <Edit3 className="size-4" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="text-destructive hover:bg-destructive/10"
                          onClick={() => excluir(item.id)}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })}
              {!filtrados.length && !loading && (
                <div className="p-8 text-center text-sm text-muted-foreground">
                  Nenhum registro encontrado nesta aba.
                </div>
              )}
            </div>
          )}

          {/* Modal Novo / Editar */}
          {modalAberto && (
            <div className="fixed inset-0 z-50 bg-black/50 grid place-items-center p-4 overflow-y-auto">
              <div className="bg-background rounded-xl p-6 max-w-lg w-full space-y-4 shadow-xl my-8">
                <h2 className="text-xl font-bold uppercase">
                  {modoCadastroColaborador
                    ? editandoId
                      ? "Editar colaborador"
                      : "Cadastrar colaborador"
                    : editandoId
                      ? "Editar Lançamento"
                      : `Novo Lançamento — ${subabaAtiva}`}
                </h2>
                {modoCadastroColaborador && (
                  <p className="text-sm text-muted-foreground">
                    Dados cadastrais não geram pagamento nem alteram o total da folha.
                  </p>
                )}
                <form onSubmit={salvar} className="space-y-4">
                  {!modoCadastroColaborador && (
                    <div className="space-y-1">
                      <Label>Título / Nome</Label>
                      <Input
                        aria-label="Título ou Nome"
                        value={titulo}
                        onChange={(e) => setTitulo(e.target.value)}
                        required
                        placeholder="Ex.: Salário João da Silva / Compra Diesel"
                      />
                    </div>
                  )}

                  {!modoCadastroColaborador && (
                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <Label>Categoria</Label>
                        <Input
                          aria-label="Categoria"
                          value={categoria}
                          onChange={(e) => setCategoria(e.target.value)}
                          placeholder="Ex.: Salário / Manutenção"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label>Data</Label>
                        <Input
                          aria-label="Data do lançamento"
                          type="date"
                          value={data}
                          onChange={(e) => setData(e.target.value)}
                          required
                        />
                      </div>
                    </div>
                  )}

                  {subabaAtiva === "funcionarios" && (
                    <div className="space-y-3 border-t pt-3">
                      <h3 className="font-semibold text-sm">Dados do colaborador</h3>
                      <label className="block text-sm">
                        Tipo de vínculo
                        <select
                          aria-label="Tipo de vínculo"
                          className="h-10 w-full rounded-md border px-2 bg-background"
                          value={vinculoFolha}
                          onChange={(e) => setVinculoFolha(e.target.value as VinculoFolha)}
                        >
                          <option value="nao_informado">Não informado — exige conferência</option>
                          <option value="clt">CLT</option>
                          <option value="aprendiz">Jovem aprendiz</option>
                          <option value="outro">Outro vínculo</option>
                        </select>
                      </label>
                      <p className="text-sm rounded border p-2">
                        Os valores apresentados são estimativas gerenciais. Como envolvem valores
                        trabalhistas, os cálculos e o recibo devem ser conferidos e validados pelo
                        contador antes de serem usados como documento definitivo.
                      </p>
                      {vinculoFolha === "clt" || vinculoFolha === "aprendiz" ? (
                        <p className="text-sm">
                          INSS estimado:{" "}
                          {(() => {
                            const v = estimarEncargosFolha(
                              Math.round((parseFloat(salarioBase) || 0) * 100),
                              data.slice(0, 7),
                              vinculoFolha,
                            );
                            return v.inssCentavos === null
                              ? "tabela indisponível para esta competência; cálculo automático bloqueado"
                              : `R$ ${(v.inssCentavos / 100).toFixed(2)} · FGTS da empresa: R$ ${((v.fgtsCentavos ?? 0) / 100).toFixed(2)}`;
                          })()}
                        </p>
                      ) : (
                        <p className="text-sm">
                          Informe o vínculo para calcular encargos CLT; outros vínculos exigem
                          conferência manual.
                        </p>
                      )}
                      {!modoCadastroColaborador && (
                        <div className="space-y-2 rounded border p-3 text-sm">
                          <label>
                            Colaborador cadastrado
                            <select
                              aria-label="Colaborador da folha"
                              className="h-10 w-full rounded border bg-background"
                              value={colaboradorFolha}
                              onChange={(e) => {
                                const id = e.target.value;
                                setColaboradorFolha(id);
                                const c = lancamentos.find(
                                  (item) =>
                                    item.detalhes?.tipo_registro === "cadastro" &&
                                    item.detalhes?.colaborador_id === id,
                                );
                                if (c) {
                                  setTitulo(c.titulo);
                                  setSalarioBase(String(c.detalhes?.salario_base ?? ""));
                                  setVinculoFolha(c.detalhes?.vinculo ?? "nao_informado");
                                  setDsrHabilitado(c.detalhes?.dsr_habilitado ?? true);
                                }
                              }}
                            >
                              <option value="">Selecione</option>
                              {lancamentos
                                .filter(
                                  (c) =>
                                    c.detalhes?.tipo_registro === "cadastro" &&
                                    c.detalhes?.colaborador_id,
                                )
                                .map((c) => (
                                  <option key={c.id} value={c.detalhes.colaborador_id}>
                                    {c.titulo}
                                  </option>
                                ))}
                            </select>
                          </label>
                          <label className="flex gap-2">
                            <input
                              type="checkbox"
                              checked={dsrHabilitado}
                              onChange={(e) => setDsrHabilitado(e.target.checked)}
                            />{" "}
                            Descontar DSR na semana com falta injustificada (jornada de referência:
                            44 h: segunda a sexta 8 h e sábado 4 h).
                          </label>
                          <p role="status">{estadoPresencas}</p>
                          {resumoPresenca && (
                            <p>
                              Faltas: {(resumoPresenca.descontoFaltasCentavos / 100).toFixed(2)} ·
                              DSR: {((resumoPresenca.descontoDsrCentavos ?? 0) / 100).toFixed(2)} ·
                              Faltas: {resumoPresenca.diasInteiros} · Meios dias:{" "}
                              {resumoPresenca.meiosDiasSomente} · Justificadas:{" "}
                              {resumoPresenca.justificadas}
                            </p>
                          )}
                        </div>
                      )}

                      {modoCadastroColaborador && (
                        <label className="flex gap-2 text-sm">
                          <input
                            type="checkbox"
                            checked={dsrHabilitado}
                            onChange={(e) => setDsrHabilitado(e.target.checked)}
                          />{" "}
                          Descontar DSR na semana com falta injustificada (jornada de referência: 44
                          h, segunda a sábado).
                        </label>
                      )}
                      {modoCadastroColaborador && (
                        <div className="space-y-1">
                          <Label>Nome completo</Label>
                          <Input
                            aria-label="Nome completo do colaborador"
                            autoFocus
                            value={titulo}
                            onChange={(e) => setTitulo(e.target.value)}
                            required
                            maxLength={160}
                            placeholder="Nome completo"
                          />
                        </div>
                      )}
                      <div className="grid grid-cols-2 gap-2">
                        <div className="space-y-1">
                          <Label>Cargo / Função</Label>
                          <select
                            aria-label="Cargo ou função"
                            className="h-10 w-full rounded-md border px-2 text-sm bg-background"
                            value={cargoFunc}
                            onChange={(e) => setCargoFunc(e.target.value)}
                          >
                            <option value="Cortador">Cortador</option>
                            <option value="Tratorista">Tratorista</option>
                            <option value="Romaneador">Romaneador</option>
                            <option value="Motorista">Motorista</option>
                            <option value="Gerente de pátio">Gerente de pátio</option>
                            <option value="Gerente de escritório">Gerente de escritório</option>
                            <option value="Engenheiro Florestal">Engenheiro Florestal</option>
                          </select>
                        </div>
                        <div className="space-y-1">
                          <Label>Salário Base (R$)</Label>
                          <Input
                            aria-label="Salário Base em reais"
                            type="number"
                            step="0.01"
                            value={salarioBase}
                            onChange={(e) => setSalarioBase(e.target.value)}
                            placeholder="0.00"
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div className="space-y-1">
                          <Label>CPF</Label>
                          <Input
                            aria-label="CPF do colaborador"
                            value={cpfFunc}
                            onChange={(e) =>
                              setCpfFunc(
                                e.target.value
                                  .replace(/\D/g, "")
                                  .slice(0, 11)
                                  .replace(/(\d{3})(\d)/, "$1.$2")
                                  .replace(/(\d{3})(\d)/, "$1.$2")
                                  .replace(/(\d{3})(\d{1,2})$/, "$1-$2"),
                              )
                            }
                            inputMode="numeric"
                            maxLength={14}
                            placeholder="000.000.000-00"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label>Chave PIX</Label>
                          <Input
                            aria-label="Chave PIX"
                            value={pixFunc}
                            onChange={(e) => setPixFunc(e.target.value)}
                            placeholder="CPF, e-mail ou telefone"
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div className="space-y-1">
                          <Label>E-mail</Label>
                          <Input
                            aria-label="E-mail do colaborador"
                            type="email"
                            value={emailFunc}
                            onChange={(e) => setEmailFunc(e.target.value)}
                            placeholder="nome@exemplo.com"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label>Nascimento</Label>
                          <Input
                            aria-label="Data de nascimento"
                            type="date"
                            value={nascimentoFunc}
                            onChange={(e) => setNascimentoFunc(e.target.value)}
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        <div className="space-y-1">
                          <Label>Vestuário</Label>
                          <Input
                            aria-label="Vestuário"
                            value={vestuarioFunc}
                            onChange={(e) => setVestuarioFunc(e.target.value)}
                            placeholder="Ex.: G"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label>Calçado</Label>
                          <Input
                            aria-label="Calçado"
                            value={calcadoFunc}
                            onChange={(e) => setCalcadoFunc(e.target.value)}
                            placeholder="Ex.: 42"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label>Admissão</Label>
                          <Input
                            aria-label="Data de admissão"
                            type="date"
                            value={admissaoFunc}
                            onChange={(e) => setAdmissaoFunc(e.target.value)}
                          />
                        </div>
                      </div>
                      <h3 className="border-t pt-3 font-semibold text-sm">Salário e pagamento</h3>
                      <div className="grid grid-cols-2 gap-2">
                        <div className="space-y-1">
                          <Label>Pagamento da quinzena (dia)</Label>
                          <Input
                            aria-label="Dia do pagamento da quinzena"
                            type="number"
                            min="1"
                            max="31"
                            value={diaQuinzena}
                            onChange={(e) => setDiaQuinzena(e.target.value)}
                          />
                        </div>
                        <div className="space-y-1">
                          <Label>Pagamento mensal (dia)</Label>
                          <Input
                            aria-label="Dia do pagamento mensal"
                            type="number"
                            min="1"
                            max="31"
                            value={diaPagamento}
                            onChange={(e) => setDiaPagamento(e.target.value)}
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        <div className="space-y-1">
                          <Label>Adicionais / Prêmios</Label>
                          <Input
                            aria-label="Adicionais ou Prêmios"
                            type="number"
                            step="0.01"
                            value={adicionais}
                            onChange={(e) => setAdicionais(e.target.value)}
                          />
                        </div>
                        <div className="space-y-1">
                          <Label>Outros descontos (não incluir pagamentos registrados)</Label>
                          <Input
                            aria-label="Outros descontos"
                            type="number"
                            step="0.01"
                            value={descontos}
                            onChange={(e) => setDescontos(e.target.value)}
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {subabaAtiva === "insumos" && (
                    <div className="space-y-3 border-t pt-3">
                      <h3 className="font-semibold text-sm">Detalhes da Compra de Insumos</h3>
                      <div className="grid grid-cols-2 gap-2">
                        <div className="space-y-1">
                          <Label>Quantidade</Label>
                          <Input
                            aria-label="Quantidade"
                            type="number"
                            step="0.01"
                            value={quantidade}
                            onChange={(e) => setQuantidade(e.target.value)}
                          />
                        </div>
                        <div className="space-y-1">
                          <Label>Valor Unitário (R$)</Label>
                          <Input
                            aria-label="Valor unitário"
                            type="number"
                            step="0.01"
                            value={valorUnitario}
                            onChange={(e) => setValorUnitario(e.target.value)}
                            placeholder="0.00"
                          />
                        </div>
                      </div>
                      <div className="space-y-1">
                        <Label>Fornecedor</Label>
                        <Input
                          aria-label="Fornecedor"
                          value={fornecedor}
                          onChange={(e) => setFornecedor(e.target.value)}
                          placeholder="Nome do fornecedor"
                        />
                      </div>
                    </div>
                  )}

                  {!modoCadastroColaborador && (
                    <div className="space-y-1">
                      <Label>Valor Total (R$)</Label>
                      <Input
                        aria-label="Valor total em reais"
                        type="number"
                        step="0.01"
                        value={valor}
                        onChange={(e) => setValor(e.target.value)}
                        required
                        placeholder="0.00"
                      />
                    </div>
                  )}

                  {!modoCadastroColaborador && (
                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <Label>Status</Label>
                        <select
                          aria-label="Status do lançamento"
                          className="h-10 w-full rounded-md border px-3 text-sm bg-background"
                          value={status}
                          onChange={(e) => setStatus(e.target.value as typeof status)}
                        >
                          <option value="pendente">Pendente</option>
                          <option value="pago">Pago</option>
                        </select>
                      </div>
                      <div className="space-y-1">
                        <Label>AUTEX / Fazenda (Opcional)</Label>
                        <Input
                          aria-label="AUTEX ou Fazenda opcional"
                          value={autex}
                          onChange={(e) => setAutex(e.target.value)}
                          placeholder="Nº da AUTEX"
                        />
                      </div>
                    </div>
                  )}

                  <div className="space-y-1">
                    <Label>Descrição / Observações</Label>
                    <textarea
                      aria-label="Descrição ou observações"
                      className="w-full rounded-md border bg-background p-2 text-sm min-h-20"
                      value={descricao}
                      onChange={(e) => setDescricao(e.target.value)}
                      placeholder="Detalhes adicionais…"
                    />
                  </div>

                  <div className="flex justify-end gap-2 pt-2">
                    <Button type="button" variant="outline" onClick={() => setModalAberto(false)}>
                      Cancelar
                    </Button>
                    <Button
                      type="submit"
                      disabled={
                        busy ||
                        (somenteLeitura &&
                          !modoCadastroColaborador &&
                          (subabaAtiva !== "despesas" || !!editandoId))
                      }
                    >
                      {busy
                        ? "Salvando…"
                        : modoCadastroColaborador
                          ? "Salvar colaborador"
                          : "Salvar Lançamento"}
                    </Button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* Modal Demissão */}
          {demissaoAberto && funcionarioDemissao && (
            <div className="fixed inset-0 z-50 bg-black/50 grid place-items-center p-4">
              <div className="bg-background rounded-xl p-6 max-w-md w-full space-y-4 shadow-xl">
                <h2 className="text-xl font-bold uppercase">
                  Registrar Demissão — {funcionarioDemissao.titulo}
                </h2>
                <div className="space-y-3 text-sm">
                  <div className="space-y-1">
                    <Label>Data da Demissão</Label>
                    <Input
                      aria-label="Data da demissão"
                      type="date"
                      value={dataDemissao}
                      onChange={(e) => setDataDemissao(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Tipo de Rescisão</Label>
                    <select
                      aria-label="Tipo de rescisão"
                      className="h-10 w-full rounded-md border px-2 text-sm bg-background"
                      value={tipoDemissao}
                      onChange={(e) => setTipoDemissao(e.target.value)}
                    >
                      <option value="Sem justa causa">Sem justa causa</option>
                      <option value="Pedido de demissão">Pedido de demissão</option>
                      <option value="Término de contrato de experiência">
                        Término de contrato de experiência
                      </option>
                      <option value="Justa causa">Justa causa</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label>Observação / Motivo</Label>
                    <textarea
                      aria-label="Observação ou motivo da demissão"
                      className="w-full rounded-md border bg-background p-2 text-sm"
                      value={motivoDemissao}
                      onChange={(e) => setMotivoDemissao(e.target.value)}
                      placeholder="Motivo do desligamento…"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <Button variant="outline" onClick={() => setDemissaoAberto(false)}>
                    Cancelar
                  </Button>
                  <Button variant="destructive" onClick={confirmarDemissao}>
                    Confirmar Desligamento
                  </Button>
                </div>
              </div>
            </div>
          )}

          {pagamentosItem && pagamentosItem.detalhes.colaborador_id && session?.user.id && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Pagamentos da folha"
              className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/50 p-4"
            >
              <div className="my-8 w-full max-w-xl space-y-3 rounded-xl bg-background p-5">
                <h2 className="font-bold">
                  {pagamentosItem.titulo} · {pagamentosItem.data.slice(0, 7)}
                </h2>
                <div className="space-y-1 rounded border p-3 text-sm">
                  <p>
                    Salário-base: R$ {Number(pagamentosItem.detalhes.salario_base ?? 0).toFixed(2)}{" "}
                    · INSS: R$ {Number(pagamentosItem.detalhes.inss ?? 0).toFixed(2)}
                  </p>
                  {pagamentosItem.detalhes.desconto_faltas !== undefined ? (
                    <p>
                      Faltas: R$ {Number(pagamentosItem.detalhes.desconto_faltas).toFixed(2)} · DSR:
                      R$ {Number(pagamentosItem.detalhes.desconto_dsr ?? 0).toFixed(2)}
                    </p>
                  ) : (
                    <p>
                      Faltas e DSR (histórico): R${" "}
                      {Number(pagamentosItem.detalhes.desconto_faltas_dsr ?? 0).toFixed(2)}
                    </p>
                  )}
                  <p>Líquido antes dos pagamentos: R$ {Number(pagamentosItem.valor).toFixed(2)}</p>
                </div>
                <PagamentosFolha
                  empresa={pagamentosItem.empresa_id}
                  usuario={session.user.id}
                  fechamento={pagamentosItem.id}
                  colaborador={pagamentosItem.detalhes.colaborador_id}
                  competencia={pagamentosItem.data.slice(0, 7)}
                  liquido={Number(pagamentosItem.valor)}
                  bloqueado={pagamentosItem.status === "pago"}
                  podeRegistrar={
                    papel === "superadmin" ||
                    papel === "admin_empresa" ||
                    papel === "gerente_escritorio"
                  }
                />
                <Button type="button" variant="outline" onClick={() => setPagamentosItem(null)}>
                  Fechar
                </Button>
              </div>
            </div>
          )}
          {/* Modal Recibo de Pagamento */}
          {reciboAberto && funcionarioRecibo && (
            <div className="recibo-folha-overlay fixed inset-0 z-50 bg-black/50 grid place-items-center p-4 overflow-y-auto">
              <div className="recibo-folha-impressao bg-white text-black rounded-xl p-8 max-w-xl w-full space-y-6 shadow-2xl my-8">
                <div className="text-center border-b pb-4">
                  <h2 className="text-xl font-bold uppercase">Demonstrativo gerencial da folha</h2>
                  <p className="text-sm font-semibold border p-3">
                    Os valores apresentados são estimativas gerenciais. Como envolvem valores
                    trabalhistas, os cálculos e o recibo devem ser conferidos e validados pelo
                    contador antes de serem usados como documento definitivo.
                  </p>
                  <p className="text-xs text-gray-600">Gestor Florestal — Controle Trabalhista</p>
                </div>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span>Colaborador:</span>
                    <strong>{funcionarioRecibo.titulo}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span>CPF:</span>
                    <strong>{funcionarioRecibo.detalhes?.cpf || "Não informado"}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span>Cargo:</span>
                    <strong>{funcionarioRecibo.detalhes?.cargo || "Colaborador"}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span>Chave PIX:</span>
                    <strong>{funcionarioRecibo.detalhes?.pix || "Não informada"}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span>Data do lançamento:</span>
                    <strong>{funcionarioRecibo.data}</strong>
                  </div>
                </div>
                <div className="border rounded-lg p-4 space-y-2 text-sm bg-gray-50">
                  <div className="flex justify-between">
                    <span>Salário Base:</span>
                    <span>
                      R${" "}
                      {Number(
                        funcionarioRecibo.detalhes?.salario_base || funcionarioRecibo.valor,
                      ).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Adicionais / Prêmios:</span>
                    <span>
                      + R${" "}
                      {Number(funcionarioRecibo.detalhes?.adicionais || 0).toLocaleString("pt-BR", {
                        minimumFractionDigits: 2,
                      })}
                    </span>
                  </div>
                  <div className="flex justify-between text-red-600">
                    <span>Desconto INSS (Progressivo):</span>
                    <span>
                      - R${" "}
                      {Number(funcionarioRecibo.detalhes?.inss || 0).toLocaleString("pt-BR", {
                        minimumFractionDigits: 2,
                      })}
                    </span>
                  </div>
                  {funcionarioRecibo.detalhes?.desconto_faltas !== undefined ? (
                    <>
                      <div className="flex justify-between text-red-600">
                        <span>Desconto de faltas:</span>
                        <span>
                          - R${" "}
                          {Number(funcionarioRecibo.detalhes.desconto_faltas).toLocaleString(
                            "pt-BR",
                            {
                              minimumFractionDigits: 2,
                            },
                          )}
                        </span>
                      </div>
                      <div className="flex justify-between text-red-600">
                        <span>Desconto de DSR:</span>
                        <span>
                          - R${" "}
                          {Number(funcionarioRecibo.detalhes.desconto_dsr ?? 0).toLocaleString(
                            "pt-BR",
                            { minimumFractionDigits: 2 },
                          )}
                        </span>
                      </div>
                    </>
                  ) : (
                    <div className="flex justify-between text-red-600">
                      <span>Faltas e DSR (histórico):</span>
                      <span>
                        - R${" "}
                        {Number(
                          funcionarioRecibo.detalhes?.desconto_faltas_dsr ?? 0,
                        ).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between text-red-600">
                    <span>Outros descontos conferidos:</span>
                    <span>
                      - R${" "}
                      {Number(funcionarioRecibo.detalhes?.descontos || 0).toLocaleString("pt-BR", {
                        minimumFractionDigits: 2,
                      })}
                    </span>
                  </div>
                  <div className="border-t pt-2 flex justify-between font-bold text-base text-green-700">
                    <span>Líquido da competência (antes dos pagamentos):</span>
                    <span>
                      R${" "}
                      {Number(funcionarioRecibo.valor).toLocaleString("pt-BR", {
                        minimumFractionDigits: 2,
                      })}
                    </span>
                  </div>
                </div>
                {funcionarioRecibo.detalhes?.tipo_registro === "folha" &&
                  funcionarioRecibo.detalhes.colaborador_id &&
                  session?.user.id && (
                    <PagamentosFolha
                      empresa={funcionarioRecibo.empresa_id}
                      usuario={session.user.id}
                      fechamento={funcionarioRecibo.id}
                      colaborador={funcionarioRecibo.detalhes.colaborador_id}
                      competencia={funcionarioRecibo.data.slice(0, 7)}
                      liquido={Number(funcionarioRecibo.valor)}
                      bloqueado={funcionarioRecibo.status === "pago"}
                      somenteConsulta
                      aoConfirmarHistorico={setReciboHistoricoPronto}
                    />
                  )}
                <div className="pt-12 text-center space-y-1">
                  <div className="border-t border-black w-64 mx-auto pt-1"></div>
                  <p className="text-xs font-semibold">{funcionarioRecibo.titulo}</p>
                  <p className="text-[10px] text-gray-500">Assinatura do Colaborador</p>
                </div>
                <div className="flex justify-end gap-2 pt-4 no-print">
                  <Button
                    variant="outline"
                    disabled={
                      Boolean(
                        funcionarioRecibo.detalhes?.tipo_registro === "folha" &&
                        funcionarioRecibo.detalhes.colaborador_id,
                      ) && !reciboHistoricoPronto
                    }
                    onClick={() => window.print()}
                  >
                    <Printer className="size-4 mr-1" /> Imprimir
                  </Button>
                  <Button onClick={() => setReciboAberto(false)}>Fechar</Button>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
