import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { getEmpresaAtiva } from "@/lib/empresa";
import { podeOperarPresenca } from "@/lib/funcoes";
import {
  guardarColaboradorLocal,
  guardarPresencaComHistorico,
  mesclarPresencasRemotas,
  confirmarPresencaEnviada,
  listarColaboradoresLocais,
  listarPresencasLocais,
  listarPresencasEmpresa,
  sincronizarColaboradoresFinanceiros,
  type ColaboradorLocal,
  type PresencaLocal,
  type PresencaStatus,
} from "@/lib/campo-local";
import { Button } from "@/components/ui/button";
import { ConferirPresencas } from "@/components/ConferirPresencas";
import { resumirPresencas } from "@/lib/resumo-presenca";

export const Route = createFileRoute("/presenca")({
  staticData: { sitemap: false },
  component: PresencaPage,
});

const STATUS: { valor: PresencaStatus; label: string }[] = [
  { valor: "presente", label: "Presente" },
  { valor: "meio_dia", label: "Meio Dia" },
  { valor: "falta_dia_todo", label: "Falta Dia Todo" },
  { valor: "falta_justificada", label: "Falta Justificada" },
];
const hojeLocal = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const equipeSemDuplicatas = (registros: ColaboradorLocal[]) => {
  const porId = new Map(registros.map((registro) => [registro.id, registro]));
  return [...porId.values()].sort(
    (a, b) => Number(b.ativo) - Number(a.ativo) || a.nome.localeCompare(b.nome, "pt-BR"),
  );
};

function PresencaPage() {
  const { session, empresaId, papel } = useAuth();
  const empresa = getEmpresaAtiva() ?? empresaId;
  const usuario = session?.user.id ?? "";
  const podeRegistrar = podeOperarPresenca(papel);
  const [data, setData] = useState(hojeLocal);
  const [turno, setTurno] = useState<"08h" | "14h">(new Date().getHours() < 12 ? "08h" : "14h");
  const [funcionario, setFuncionario] = useState("");
  const [colaboradorSelecionado, setColaboradorSelecionado] = useState("");
  const [colaboradores, setColaboradores] = useState<ColaboradorLocal[]>([]);
  const [avisoEquipe, setAvisoEquipe] = useState("");
  const [avisoSincronizacao, setAvisoSincronizacao] = useState("");
  const [fichaAberta, setFichaAberta] = useState(false);
  const [fichaId, setFichaId] = useState<string | null>(null);
  const [fichaNome, setFichaNome] = useState("");
  const [fichaFuncao, setFichaFuncao] = useState("");
  const [fichaEquipe, setFichaEquipe] = useState("");
  const [fichaObservacoes, setFichaObservacoes] = useState("");
  const [salvandoFicha, setSalvandoFicha] = useState(false);
  const [status, setStatus] = useState<PresencaStatus>("presente");
  const [justificativa, setJustificativa] = useState("");
  const [registros, setRegistros] = useState<PresencaLocal[]>([]);
  const [salvando, setSalvando] = useState(false);
  const [corrigindoId, setCorrigindoId] = useState<string | null>(null);
  const [online, setOnline] = useState(() => typeof navigator === "undefined" || navigator.onLine);

  const atualizarColaboradores = useCallback(async () => {
    if (!empresa) {
      setColaboradores([]);
      return;
    }
    let locais = await listarColaboradoresLocais(empresa);
    setColaboradores(equipeSemDuplicatas(locais));
    if (typeof navigator === "undefined" || !navigator.onLine) {
      setAvisoEquipe(
        locais.some((c) => c.origem === "financeiro")
          ? "Sem conexão: usando a equipe Financeira salva neste aparelho."
          : "Sem conexão: usando fichas salvas neste aparelho.",
      );
      return;
    }
    try {
      // Somente os campos de identificação chegam à tela de presença; detalhes com CPF, PIX e salário não são selecionados.
      const { data: dados, error } = await supabase
        .from("financeiro_lancamentos")
        .select(
          "id,titulo,criado_em,cargo:detalhes->>cargo,status_colaborador:detalhes->>status,tipo_registro:detalhes->>tipo_registro,colaborador_id:detalhes->>colaborador_id",
        )
        .eq("empresa_id", empresa)
        .eq("subaba", "funcionarios")
        .order("data", { ascending: false });
      if (error) throw error;
      const porPessoa = new Map<string, ColaboradorLocal>();
      const perfisCadastro = new Set<string>();
      for (const row of (dados ?? []) as unknown as Array<Record<string, unknown>>) {
        const nome = String(row["titulo"] ?? "").trim();
        if (nome.length < 2) continue;
        const chaveNome = nome
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .toLocaleLowerCase("pt-BR");
        const idFinanceiro = String(row["colaborador_id"] ?? "").trim();
        const id = `financeiro:${idFinanceiro || chaveNome}`;
        const chave = idFinanceiro || chaveNome;
        const candidato: ColaboradorLocal = {
          id,
          empresaId: empresa,
          nome,
          funcao: String(row["cargo"] ?? "Colaborador"),
          equipe: null,
          observacoes: null,
          ativo: row["status_colaborador"] !== "demitido",
          origem: "financeiro",
          criadoEm: String(row["criado_em"] ?? new Date().toISOString()),
          atualizadoEm: String(row["criado_em"] ?? new Date().toISOString()),
        };
        const anterior = porPessoa.get(chave);
        const cadastro = row["tipo_registro"] === "cadastro";
        if (!anterior || (cadastro && !perfisCadastro.has(chave))) {
          porPessoa.set(chave, candidato);
          if (cadastro) perfisCadastro.add(chave);
        }
      }
      await sincronizarColaboradoresFinanceiros(empresa, [...porPessoa.values()]);
      locais = await listarColaboradoresLocais(empresa);
      setColaboradores(equipeSemDuplicatas(locais));
      setAvisoEquipe("");
    } catch (error) {
      setAvisoEquipe(
        "A lista Financeira não está disponível por permissão ou conexão. Usando os nomes salvos neste aparelho; mantenha o registro manual se necessário.",
      );
      console.warn("Lista mínima de colaboradores da Financeira indisponível na Presença.", error);
    }
  }, [empresa]);

  useEffect(() => {
    void atualizarColaboradores().catch(() =>
      toast.error("Não foi possível carregar as fichas locais."),
    );
  }, [atualizarColaboradores]);

  const atualizar = useCallback(async () => {
    if (!empresa || !usuario) {
      setRegistros([]);
      return;
    }
    let locais = await listarPresencasEmpresa(empresa, usuario);
    if (navigator.onLine) {
      try {
        const tabela = supabase.from("presencas_diarias" as never) as unknown as {
          select: (fields: string) => {
            eq: (
              column: string,
              value: string,
            ) => {
              order: (
                column: string,
                options: { ascending: boolean },
              ) => {
                order: (
                  column: string,
                  options: { ascending: boolean },
                ) => {
                  range: (
                    from: number,
                    to: number,
                  ) => Promise<{
                    data: Record<string, unknown>[] | null;
                    error: { message: string } | null;
                  }>;
                };
              };
            };
          };
        };
        const nuvem: Record<string, unknown>[] = [];
        let error: { message: string } | null = null;
        for (let inicio = 0; ; inicio += 500) {
          const pagina = await tabela
            .select(
              "id,empresa_id,registrado_por,colaborador_id,funcionario,data,turno,status,justificativa,criado_em",
            )
            .eq("empresa_id", empresa)
            .order("data", { ascending: false })
            .order("id", { ascending: true })
            .range(inicio, inicio + 499);
          if (pagina.error) {
            error = pagina.error;
            break;
          }
          nuvem.push(...(pagina.data ?? []));
          if ((pagina.data?.length ?? 0) < 500) break;
        }
        if (!error) {
          const remotas = nuvem.map((row): PresencaLocal => ({
            id: String(row["id"]),
            empresaId: String(row["empresa_id"]),
            funcionarioId: String(row["registrado_por"]),
            funcionarioNome: String(row["funcionario"]),
            colaboradorId: row["colaborador_id"] == null ? null : String(row["colaborador_id"]),
            data: String(row["data"]),
            turno: row["turno"] as "08h" | "14h",
            status: row["status"] as PresencaStatus,
            justificativa: row["justificativa"] == null ? null : String(row["justificativa"]),
            criadoEm: String(row["criado_em"]),
            sincronizadaEm: String(row["criado_em"]),
          }));
          await mesclarPresencasRemotas(empresa, usuario, remotas);
          locais = await listarPresencasEmpresa(empresa, usuario);
        } else if (error)
          setAvisoSincronizacao(
            `Não foi possível consultar presenças na nuvem: ${error.message}. Os registros locais foram preservados.`,
          );
      } catch {
        setAvisoSincronizacao(
          "Não foi possível consultar presenças na nuvem. Os registros locais foram preservados.",
        );
      }
    }
    setRegistros(locais);
  }, [empresa, usuario]);

  const sincronizar = useCallback(async () => {
    if (!empresa || !usuario || !navigator.onLine) return;
    const pendentes = (await listarPresencasLocais(empresa, usuario)).filter(
      (p) => !p.sincronizadaEm,
    );
    for (const p of pendentes) {
      const tabela = supabase.from("presencas_diarias" as never) as unknown as {
        upsert: (
          row: Record<string, unknown>,
          options: { onConflict: string },
        ) => Promise<{ error: { message: string } | null }>;
      };
      const { data: sessaoAtual, error: erroSessao } = await supabase.auth.getSession();
      if (erroSessao || sessaoAtual.session?.user.id !== usuario)
        throw new Error("A sessão mudou. A presença continua pendente neste aparelho.");
      const { error } = await tabela.upsert(
        {
          id: p.id,
          empresa_id: p.empresaId,
          registrado_por: usuario,
          funcionario: p.funcionarioNome,
          colaborador_id: p.colaboradorId ?? null,
          data: p.data,
          turno: p.turno,
          status: p.status,
          justificativa: p.justificativa,
        },
        { onConflict: "empresa_id,funcionario,data,turno" },
      );
      if (error) {
        setAvisoSincronizacao(
          `Presenças pendentes: ${error.message}. Os registros permanecem neste aparelho.`,
        );
        throw new Error(error.message);
      }
      await confirmarPresencaEnviada(p);
    }
    await atualizar();
  }, [empresa, usuario, atualizar]);

  useEffect(() => {
    void atualizar().then(() =>
      sincronizar().catch(() => toast.warning("Presenças locais aguardam sincronização.")),
    );
  }, [atualizar, sincronizar]);
  useEffect(() => {
    const mudou = () => {
      setOnline(navigator.onLine);
      if (navigator.onLine)
        void sincronizar().catch(() =>
          toast.error("Presença salva no aparelho; sincronização pendente."),
        );
    };
    window.addEventListener("online", mudou);
    window.addEventListener("offline", mudou);
    return () => {
      window.removeEventListener("online", mudou);
      window.removeEventListener("offline", mudou);
    };
  }, [sincronizar]);

  const doDia = useMemo(() => registros.filter((p) => p.data === data), [registros, data]);
  const idResumo = colaboradorSelecionado.startsWith("financeiro:")
    ? colaboradorSelecionado.slice("financeiro:".length)
    : colaboradorSelecionado;
  const resumoMensal = useMemo(() => {
    if (!empresa || !idResumo || idResumo === "manual") return null;
    try {
      return resumirPresencas(registros, empresa, idResumo, data.slice(0, 7));
    } catch {
      return null;
    }
  }, [registros, empresa, idResumo, data]);

  function corrigirPresenca(p: PresencaLocal) {
    setCorrigindoId(p.id);
    setData(p.data);
    setTurno(p.turno);
    setFuncionario(p.funcionarioNome);
    setColaboradorSelecionado(
      colaboradores.find(
        (c) => c.id === p.colaboradorId || c.id === `financeiro:${p.colaboradorId}`,
      )?.id ?? "manual",
    );
    setStatus(p.status);
    setJustificativa(p.justificativa ?? "");
  }

  function abrirFicha(colaborador?: ColaboradorLocal) {
    setFichaId(colaborador?.id ?? null);
    setFichaNome(colaborador?.nome ?? "");
    setFichaFuncao(colaborador?.funcao ?? "");
    setFichaEquipe(colaborador?.equipe ?? "");
    setFichaObservacoes(colaborador?.observacoes ?? "");
    setFichaAberta(true);
  }

  async function salvarFicha() {
    const nome = fichaNome.trim();
    const funcao = fichaFuncao.trim();
    if (!empresa || nome.length < 2 || funcao.length < 2 || salvandoFicha) {
      if (nome.length < 2) toast.error("Informe o nome do colaborador.");
      else if (funcao.length < 2) toast.error("Informe a função do colaborador.");
      return;
    }
    setSalvandoFicha(true);
    try {
      const anterior = fichaId ? colaboradores.find((c) => c.id === fichaId) : undefined;
      const registro: ColaboradorLocal = {
        id: fichaId ?? crypto.randomUUID(),
        empresaId: empresa,
        nome,
        funcao,
        equipe: fichaEquipe.trim() || null,
        observacoes: fichaObservacoes.trim() || null,
        origem: "presenca",
        ativo: anterior?.ativo ?? true,
        criadoEm: anterior?.criadoEm ?? new Date().toISOString(),
        atualizadoEm: new Date().toISOString(),
      };
      await guardarColaboradorLocal(registro);
      await atualizarColaboradores();
      setColaboradorSelecionado(registro.id);
      setFuncionario(registro.nome);
      setFichaAberta(false);
      toast.success("Ficha salva neste aparelho para a empresa ativa.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível salvar a ficha.");
    } finally {
      setSalvandoFicha(false);
    }
  }

  async function alternarAtivo(colaborador: ColaboradorLocal) {
    try {
      await guardarColaboradorLocal({
        ...colaborador,
        ativo: !colaborador.ativo,
        atualizadoEm: new Date().toISOString(),
      });
      if (colaborador.ativo && colaboradorSelecionado === colaborador.id) {
        setColaboradorSelecionado("");
        setFuncionario("");
      }
      await atualizarColaboradores();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível atualizar a ficha.");
    }
  }

  async function registrar() {
    if (!empresa || !usuario || !podeRegistrar || salvando || funcionario.trim().length < 2) {
      if (funcionario.trim().length < 2) toast.error("Informe o nome do funcionário.");
      return;
    }
    if (status === "falta_justificada" && !justificativa.trim()) {
      toast.error("Informe a justificativa da falta.");
      return;
    }
    setSalvando(true);
    try {
      const nomeFuncionario = funcionario.trim();
      const anterior = registros.find(
        (p) =>
          p.data === data &&
          p.turno === turno &&
          p.funcionarioNome.toLocaleLowerCase("pt-BR") ===
            nomeFuncionario.toLocaleLowerCase("pt-BR"),
      );
      const candidatoId = colaboradorSelecionado.startsWith("financeiro:")
        ? colaboradorSelecionado.slice("financeiro:".length)
        : colaboradorSelecionado;
      const colaboradorId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        candidatoId,
      )
        ? candidatoId
        : (anterior?.colaboradorId ?? null);
      if (anterior?.colaboradorId && colaboradorId && anterior.colaboradorId !== colaboradorId)
        throw new Error(
          "Já existe presença neste turno para outro colaborador com o mesmo nome; confira antes de continuar.",
        );
      if (anterior && !anterior.colaboradorId && colaboradorId && corrigindoId !== anterior.id)
        throw new Error(
          "Registro antigo sem vínculo: use Corrigir e selecione o colaborador após conferir a identidade.",
        );
      const registro: PresencaLocal = {
        colaboradorId,
        id: anterior?.id ?? crypto.randomUUID(),
        empresaId: empresa,
        funcionarioId: usuario,
        funcionarioNome: nomeFuncionario,
        data,
        turno,
        status,
        justificativa: status === "falta_justificada" ? justificativa.trim() : null,
        criadoEm: anterior?.criadoEm ?? new Date().toISOString(),
        sincronizadaEm: null,
      };
      await guardarPresencaComHistorico(registro);
      setCorrigindoId(null);
      await atualizar();
      if (navigator.onLine) {
        try {
          await sincronizar();
          toast.success("Presença registrada e sincronizada.");
        } catch {
          toast.warning("Presença salva offline; será sincronizada quando houver conexão.");
        }
      } else toast.success("Presença salva neste aparelho; sincronização pendente.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível salvar a presença.");
    } finally {
      setSalvando(false);
    }
  }

  if (!podeRegistrar)
    return (
      <main className="mx-auto max-w-xl p-4">
        <h1 className="text-2xl font-bold">Presença diária</h1>
        <p role="alert" className="mt-4 rounded border p-3">
          Seu cargo não tem permissão para registrar presença.
        </p>
      </main>
    );

  return (
    <main className="mx-auto min-h-screen max-w-xl space-y-5 p-4 pb-24">
      <header>
        <h1 className="text-2xl font-bold">Presença diária</h1>
        <p className="text-sm text-muted-foreground">
          Registro dos turnos das 08h e 14h · {online ? "online" : "offline"}
        </p>
      </header>
      {!empresa && (
        <p role="alert" className="rounded border p-3 text-sm">
          Empresa ativa indisponível neste aparelho.
        </p>
      )}
      {avisoSincronizacao && (
        <p role="alert" className="rounded border border-amber-500 p-3 text-sm">
          {avisoSincronizacao}
        </p>
      )}
      {avisoEquipe && (
        <p role="status" className="rounded border p-3 text-xs text-muted-foreground">
          {avisoEquipe}
        </p>
      )}
      <section className="space-y-4 rounded-xl border bg-card p-4">
        <label className="block text-sm font-medium">
          Data
          <input
            type="date"
            value={data}
            onChange={(e) => setData(e.target.value)}
            className="mt-1 h-12 w-full rounded-md border bg-background px-3"
          />
        </label>
        <div className="space-y-2">
          <label className="block text-sm font-medium">
            Colaborador
            <select
              aria-label="Colaborador da chamada"
              value={colaboradorSelecionado}
              onChange={(e) => {
                const id = e.target.value;
                setColaboradorSelecionado(id);
                setFuncionario(
                  id === "manual" ? "" : (colaboradores.find((c) => c.id === id)?.nome ?? ""),
                );
              }}
              className="mt-1 h-12 w-full rounded-md border bg-background px-3"
            >
              <option value="">Selecione um colaborador</option>
              {colaboradores
                .filter((c) => c.ativo)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome} · {c.funcao}
                  </option>
                ))}
              <option value="manual">Outro nome (sem ficha)</option>
            </select>
          </label>
          {colaboradorSelecionado === "manual" && (
            <label className="block text-sm font-medium">
              Nome para esta chamada
              <input
                value={funcionario}
                onChange={(e) => setFuncionario(e.target.value)}
                maxLength={120}
                placeholder="Nome do funcionário"
                className="mt-1 h-12 w-full rounded-md border bg-background px-3"
              />
            </label>
          )}
          <Button
            type="button"
            variant="outline"
            className="min-h-11 w-full"
            onClick={() => abrirFicha()}
          >
            <span aria-hidden="true">＋</span> Cadastrar colaborador
          </Button>
        </div>
        <fieldset>
          <legend className="text-sm font-medium">Chamada</legend>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {(["08h", "14h"] as const).map((h) => (
              <Button
                key={h}
                type="button"
                variant={turno === h ? "default" : "outline"}
                className="h-12"
                aria-pressed={turno === h}
                onClick={() => setTurno(h)}
              >
                {h}
              </Button>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="text-sm font-medium">Situação</legend>
          <div className="mt-2 grid gap-2">
            {STATUS.map((s) => (
              <Button
                key={s.valor}
                type="button"
                variant={status === s.valor ? "default" : "outline"}
                className="h-12 justify-start"
                aria-pressed={status === s.valor}
                onClick={() => setStatus(s.valor)}
              >
                {s.label}
              </Button>
            ))}
          </div>
        </fieldset>
        {status === "falta_justificada" && (
          <label className="block text-sm font-medium">
            Justificativa
            <textarea
              value={justificativa}
              onChange={(e) => setJustificativa(e.target.value)}
              maxLength={500}
              required
              className="mt-1 min-h-24 w-full rounded-md border bg-background p-3"
            />
          </label>
        )}
        <Button
          type="button"
          className="h-12 w-full"
          disabled={!empresa || salvando}
          onClick={() => void registrar()}
        >
          {salvando ? "Salvando…" : `Registrar ${turno}`}
        </Button>
      </section>
      <section
        className="space-y-3 rounded-xl border bg-card p-4"
        aria-label="Fichas de colaboradores"
      >
        <div>
          <h2 className="font-semibold">Equipe desta empresa</h2>
          <p className="text-xs text-muted-foreground">
            A lista mostra apenas nome e função; fichas Financeiras ficam em cache offline por
            empresa.
          </p>
        </div>
        {colaboradores.length ? (
          <div className="divide-y">
            {colaboradores.map((c) => (
              <div key={c.id} className="flex flex-wrap items-center gap-2 py-3">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">
                    {c.nome}{" "}
                    <span className="text-xs text-muted-foreground">
                      {c.ativo ? "· Ativo" : "· Inativo"}
                    </span>
                  </p>
                  <p className="text-sm text-muted-foreground">{c.funcao}</p>
                </div>
                {c.origem !== "financeiro" && (
                  <>
                    <Button type="button" size="sm" variant="outline" onClick={() => abrirFicha(c)}>
                      Editar ficha local
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => void alternarAtivo(c)}
                    >
                      {c.ativo ? "Inativar" : "Reativar"}
                    </Button>
                  </>
                )}
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Nenhuma ficha cadastrada nesta empresa.</p>
        )}
      </section>
      <ConferirPresencas registros={registros} editar={corrigirPresenca} />
      {resumoMensal && (
        <section
          aria-label="Resumo mensal de presença"
          className="space-y-2 rounded-xl border bg-card p-4"
        >
          <h2 className="font-semibold">Resumo de {data.slice(0, 7)}</h2>
          <p className="text-xs text-muted-foreground">
            Colaborador selecionado · Dados disponíveis neste aparelho e na última consulta. Não
            considera escala, feriados ou dias sem registros.
          </p>
          <p className="text-sm">
            Dias completos: {resumoMensal.diasTrabalhados} · Meios períodos:{" "}
            {resumoMensal.meiosPeriodos}
          </p>
          <p className="text-sm">
            Faltas de dia inteiro: {resumoMensal.faltas} · Dias com falta justificada:{" "}
            {resumoMensal.justificadas}
          </p>
          <p className="text-sm">
            Turnos sem apontamento em dias registrados: {resumoMensal.periodosSemApontamento} ·
            Pendências locais: {resumoMensal.pendentes}
          </p>
          {resumoMensal.inconsistencias.length > 0 && (
            <p role="alert" className="text-sm text-destructive">
              Confira os registros divergentes: {resumoMensal.inconsistencias.join(", ")}. Eles não
              foram somados.
            </p>
          )}
        </section>
      )}
      <section aria-label="Registros do dia" className="rounded-xl border bg-card p-4">
        <h2 className="font-semibold">Chamada de {data}</h2>
        <div className="mt-2 divide-y">
          {(["08h", "14h"] as const).map((h) => (
            <div key={h} className="py-3">
              <h3 className="font-medium">{h}</h3>
              {doDia.filter((p) => p.turno === h).length ? (
                doDia
                  .filter((p) => p.turno === h)
                  .map((p) => (
                    <div key={p.id} className="flex flex-wrap justify-between gap-2 py-2 text-sm">
                      <span>{p.funcionarioNome}</span>
                      <span>
                        {STATUS.find((s) => s.valor === p.status)?.label}
                        {p.justificativa ? ` · ${p.justificativa}` : ""}
                      </span>
                      <span className="text-muted-foreground">
                        {p.sincronizadaEm ? "sincronizada" : "somente neste aparelho"}
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => corrigirPresenca(p)}
                      >
                        Corrigir
                      </Button>
                    </div>
                  ))
              ) : (
                <p className="py-2 text-sm text-muted-foreground">Nenhuma presença registrada</p>
              )}
            </div>
          ))}
        </div>
      </section>
      {fichaAberta && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-ficha-colaborador"
          className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-3"
        >
          <section className="w-full max-w-lg space-y-4 rounded-xl border bg-card p-4 shadow-xl">
            <header>
              <h2 id="titulo-ficha-colaborador" className="text-lg font-bold">
                {fichaId ? "Editar ficha do colaborador" : "Cadastrar colaborador"}
              </h2>
              <p className="text-sm text-muted-foreground">
                Dados da equipe da empresa ativa; ficam disponíveis offline neste aparelho.
              </p>
            </header>
            <label className="block text-sm font-medium">
              Nome completo
              <input
                autoFocus
                value={fichaNome}
                onChange={(e) => setFichaNome(e.target.value)}
                maxLength={120}
                className="mt-1 h-12 w-full rounded-md border bg-background px-3"
              />
            </label>
            <label className="block text-sm font-medium">
              Função
              <input
                value={fichaFuncao}
                onChange={(e) => setFichaFuncao(e.target.value)}
                maxLength={80}
                placeholder="Ex.: operador de motosserra"
                className="mt-1 h-12 w-full rounded-md border bg-background px-3"
              />
            </label>
            <label className="block text-sm font-medium">
              Equipe / frente de trabalho{" "}
              <span className="font-normal text-muted-foreground">(opcional)</span>
              <input
                value={fichaEquipe}
                onChange={(e) => setFichaEquipe(e.target.value)}
                maxLength={100}
                className="mt-1 h-12 w-full rounded-md border bg-background px-3"
              />
            </label>
            <label className="block text-sm font-medium">
              Observações <span className="font-normal text-muted-foreground">(opcional)</span>
              <textarea
                value={fichaObservacoes}
                onChange={(e) => setFichaObservacoes(e.target.value)}
                maxLength={500}
                className="mt-1 min-h-20 w-full rounded-md border bg-background p-3"
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                variant="outline"
                className="min-h-11"
                disabled={salvandoFicha}
                onClick={() => setFichaAberta(false)}
              >
                Cancelar
              </Button>
              <Button
                type="button"
                className="min-h-11"
                disabled={salvandoFicha}
                onClick={() => void salvarFicha()}
              >
                {salvandoFicha ? "Salvando…" : "Salvar ficha"}
              </Button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
