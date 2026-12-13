import { LogoGestor } from "@/components/LogoGestor";
import { Link, Navigate, Outlet, useRouterState } from "@tanstack/react-router";
import { Home, BarChart3, LogOut, TreePine, Factory, Users, Building2, ClipboardList, Download, LifeBuoy, Check, Smartphone, MapPinned, Truck, Scissors, Warehouse, DollarSign, CalendarCheck } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Input } from "./ui/input";
import { registrarLogin } from "@/lib/registro";
import { nomeAparelho, salvarNomeAparelho, detectarModelo } from "@/lib/aparelho";
import { toast } from "sonner";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "./ui/button";
import { useAuth } from "@/hooks/useAuth";
import { useSituacaoEmpresa, EmpresaInativa, AvisoDemonstracao } from "@/components/SituacaoEmpresa";
import { ApresentacaoPagina } from "@/components/apresentacao/ApresentacaoPagina";
import { supabase } from "@/integrations/supabase/client";
import { VersaoAplicativo } from "@/components/VersaoAplicativo";
import { getEmpresaAtiva, setEmpresaAtiva } from "@/lib/empresa";
import { SyncStatus } from "./SyncStatus";
import { PrepararOffline } from "./PrepararOffline";
import { useInstallApp } from "@/hooks/useInstallApp";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "./ui/dialog";
import { MANEJO, secaoDaRota, ehRotaPublica } from "@/lib/nav";
import { nomePapel, pode, rotaInicial, rotaPermitida, type Papel } from "@/lib/funcoes";
import { comCache } from "@/lib/offline/cache";
import { chaveEmpresasMenu, listarEmpresasMenu, manterNaTrocaDeEmpresa } from "@/lib/empresas-consulta";
import { EscolherAparencia } from "@/components/Aparencia";

const nav = [
  { to: "/", label: "Início", icon: Home },
  { to: "/base", label: "Manejo", icon: TreePine },
  { to: "/serraria", label: "Serraria", icon: Factory },
  { to: "/relatorios", label: "Relatórios", icon: BarChart3 },
] as const;

const navPorPapel = (papel: Papel) => [...navBase(papel), { to: "/ajuda" as const, label: "Ajuda", icon: LifeBuoy }];

const navBase = (papel: Papel) => {
  const inicio = { to: "/" as const, label: "Início", icon: Home };
  const mapa = { to: "/cortador" as const, label: "Mapa", icon: MapPinned };
  const toras = { to: "/toras" as const, label: "Toras", icon: Scissors };
  const patios = { to: "/explanadas" as const, label: "Explanadas", icon: Warehouse };
  const carga = { to: "/romaneio" as const, label: "Carregar", icon: Truck };
  const serraria = { to: "/serraria" as const, label: "Serraria", icon: Factory };
  const relatorios = { to: "/relatorios" as const, label: "Relatórios", icon: BarChart3 };
  const registros = { to: "/registros" as const, label: "Registros", icon: ClipboardList };
  const financeiro = { to: "/financeiro" as const, label: "Financeiro", icon: DollarSign };
  const fiscal = { to: "/fiscal" as const, label: "Fiscal", icon: ClipboardList };
  const usuarios = { to: "/usuarios" as const, label: "Usuários", icon: Users };

  if (papel === "superadmin" || papel === "admin_empresa" || papel === "gerente_escritorio")
    return [...nav, financeiro, fiscal, registros, usuarios];
  if (papel === "cortador" || papel === "tratorista") return [mapa, { to: "/base" as const, label: "Base", icon: TreePine }, { to: "/explanadas" as const, label: "Explanadas", icon: Warehouse }];
  if (papel === "romaneador") return [toras, patios, carga, mapa, { to: "/base" as const, label: "Base", icon: TreePine }];
  if (papel === "motorista") return [carga, { to: "/historico" as const, label: "Cargas", icon: Truck }];
  if (papel === "gerente_patio") return [serraria, { to: "/presenca" as const, label: "Presença", icon: CalendarCheck }, relatorios];
  return [inicio];
};

function nomeEmpresaSalva(usuario: string): string | null {
  try { return localStorage.getItem(`empresa-selecionada-nome:${usuario}`); } catch { return null; }
}

export function AppShell() {
  const pathname = useRouterState({ select: (r) => r.location.pathname });
  // The empty engineering workspace must not mount operational auth, queries or sync.
  if (pathname === "/engenheiro" || pathname === "/engenheiro/") return <Outlet />;
  return <OperationalAppShell />;
}

function OperationalAppShell() {
  const installation = useInstallApp();
  const { session, loading, isSuperAdmin, isAdmin, papel: papelReal, empresaId, permissoesCarregando, estadoPermissoes } = useAuth();
  const [modoSimulacao, setModoSimulacao] = useState<"real" | "simulacao">("real");
  const [simulacaoPapel, setSimulacaoPapel] = useState<string>("admin_empresa");
  const ehNeto = session?.user?.email?.toLowerCase() === "netoclemente30@gmail.com";
  const papel = (ehNeto && modoSimulacao === "simulacao" && simulacaoPapel) ? (simulacaoPapel as Papel) : papelReal;

  const qc = useQueryClient();
  const contaAnterior = useRef<string | null>(null);
  const [contextoPronto, setContextoPronto] = useState<string | null>(null);
  // React Query mantém dados em memória mesmo depois de logout/troca de usuário.
  useEffect(() => {
    const atual = session?.user.id ?? null;
    if (contaAnterior.current !== atual) {
      qc.clear();
      let selecao = "";
      try { selecao = atual && isSuperAdmin ? localStorage.getItem(`empresa-selecionada:${atual}`) ?? "" : ""; } catch { /* use own company */ }
      setEmpresaAtiva(selecao || null);
      setEmpresaSel(selecao);
      contaAnterior.current = atual;
      setContextoPronto(atual);
    }
  }, [session?.user.id, qc, isSuperAdmin]);
  async function sair() {
    const { error } = await supabase.auth.signOut({ scope: "local" });
    if (error) { toast.error(error.message); return; }
    qc.clear();
    setEmpresaAtiva(null);
    setEmpresaSel("");
    setSimulacaoPapel("");
  }
  const [empresaSel, setEmpresaSel] = useState("");
  useEffect(() => {
    if (!session || permissoesCarregando) return;
    let selecao = "";
    if (isSuperAdmin) { try { selecao = localStorage.getItem(`empresa-selecionada:${session.user.id}`) ?? ""; } catch { /* cannot recover selection */ } }
    setEmpresaAtiva(selecao || null); setEmpresaSel(selecao);
  }, [session?.user.id, isSuperAdmin, permissoesCarregando]);
  const pathname = useRouterState({ select: (r) => r.location.pathname });
  const secao = secaoDaRota(pathname, papel);
  const manejo = secao === "manejo";
  const serraria = secao === "serraria";
  const [aparelhoAberto, setAparelhoAberto] = useState(false);
  const [nomeAp, setNomeAp] = useState("");
  const [modeloAp, setModeloAp] = useState("");
  useEffect(() => {
    try { if (session && sessionStorage.getItem("login-pendente")) {
      sessionStorage.removeItem("login-pendente");
      void registrarLogin().catch(() => {});
    } } catch { /* blocked browser storage must not prevent access */ }
  }, [session]);
  async function abrirAparelho() {
    setNomeAp(nomeAparelho() ?? "");
    setAparelhoAberto(true);
    setModeloAp(await detectarModelo());
  }
  async function salvarAparelho() {
    await salvarNomeAparelho(nomeAp);
    setAparelhoAberto(false);
    toast.success(navigator.onLine ? "Nome do aparelho salvo." : "Nome salvo neste aparelho.");
  }
  const empresas = useQuery({
    queryKey: chaveEmpresasMenu(session?.user.id),
    enabled: Boolean(session) && contextoPronto === session?.user.id && !loading && !permissoesCarregando && (isSuperAdmin || ehNeto || isAdmin),
    networkMode: "always",
    queryFn: () => comCache("empresas-menu", () => listarEmpresasMenu(supabase), null),
  });
  const situacao = useSituacaoEmpresa(Boolean(session) && !isSuperAdmin);
  // Páginas públicas (QR da tora e apresentação) abrem sem login.
  if (ehRotaPublica(pathname)) return <Outlet />;
  if (loading || (session && (permissoesCarregando || contextoPronto !== session.user.id))) return <div role="status" className="min-h-screen bg-background text-foreground grid place-items-center">Abrindo dados deste aparelho…</div>;
  // Quem ainda não entrou vê a apresentação do app e abre o login em "Acessar sistema".
  if (!session) return <ApresentacaoPagina />;
  if (!isSuperAdmin && (situacao.data?.status === "inativa" || situacao.data?.status === "pendente")) return <EmpresaInativa pendente={situacao.data.status === "pendente"} sair={sair} />;
  const items = navPorPapel(papel);
  const acessoPermitido = rotaPermitida(papel, pathname);
  const somenteLeitura = papel === "gerente_escritorio";
  const abasManejo = MANEJO.filter((m) => rotaPermitida(papel, m.to));
  return (
    <div className="min-h-screen pb-24">
      <header className="no-print bg-forest text-forest-foreground px-4 py-3 flex flex-wrap items-center justify-between gap-2 sticky top-0 z-20">
        <div className="flex min-w-0 items-center gap-3 flex-wrap">
          <div className="flex items-center gap-2"><LogoGestor /><span className="font-display text-xl font-bold uppercase">Gestor Florestal</span></div>
          {(isSuperAdmin || ehNeto || isAdmin) && (
            <div className={`flex items-center gap-2 bg-forest/90 px-2 py-1 rounded-md border ${modoSimulacao === "simulacao" ? "border-amber-400 bg-amber-500/10" : "border-primary-foreground/30"}`}>
              <Building2 className="size-4 shrink-0 opacity-80" />
              <select
                aria-label="Empresa que você está visualizando"
                className="h-8 max-w-44 truncate rounded-md border border-primary-foreground/30 bg-forest px-2 text-xs text-forest-foreground"
                value={empresaSel}
                onChange={async (e) => {
                  const proxima = e.target.value;
                  await qc.cancelQueries({ predicate: (q) => !manterNaTrocaDeEmpresa(q.queryKey) });
                  qc.removeQueries({ predicate: (q) => !manterNaTrocaDeEmpresa(q.queryKey) });
                  try {
                    localStorage.setItem(`empresa-selecionada:${session.user.id}`, proxima);
                    const nome = (empresas.data ?? []).find((x) => x.id === proxima)?.nome;
                    if (nome) localStorage.setItem(`empresa-selecionada-nome:${session.user.id}`, nome);
                  } catch {}
                  setEmpresaAtiva(proxima || null);
                  setEmpresaSel(proxima);
                  void qc.invalidateQueries();
                }}
              >
                <option value="">Todas as empresas</option>
                {empresaSel && !(empresas.data ?? []).some((e) => e.id === empresaSel) && (
                  <option value={empresaSel}>{nomeEmpresaSalva(session.user.id) ?? "Empresa selecionada"}</option>
                )}
                {(empresas.data ?? []).map((e) => (
                  <option key={e.id} value={e.id}>{e.nome}</option>
                ))}
              </select>

              {empresas.isError && (
                <div role="alert" className="text-xs">
                  Não foi possível carregar as empresas.
                  <button type="button" className="ml-2 underline" onClick={() => void empresas.refetch()}>
                    Tentar novamente
                  </button>
                </div>
              )}

              {ehNeto && (
                <div className="flex items-center gap-1.5 ml-2">
                  <div className="inline-flex rounded-md border border-primary-foreground/30 p-0.5 bg-forest/80 text-xs">
                    <button
                      type="button"
                      onClick={() => { setModoSimulacao("real"); setSimulacaoPapel(""); }}
                      className={`px-2 py-0.5 rounded transition-colors ${modoSimulacao === "real" ? "bg-primary text-primary-foreground font-semibold" : "text-forest-foreground opacity-80 hover:opacity-100"}`}
                    >
                      Real
                    </button>
                    <button
                      type="button"
                      onClick={() => { setModoSimulacao("simulacao"); if (!simulacaoPapel) setSimulacaoPapel("admin_empresa"); }}
                      className={`px-2 py-0.5 rounded transition-colors ${modoSimulacao === "simulacao" ? "bg-amber-500 text-amber-950 font-semibold" : "text-forest-foreground opacity-80 hover:opacity-100"}`}
                    >
                      Simulação
                    </button>
                  </div>
                  {modoSimulacao === "simulacao" && (
                    <select
                      aria-label="Simular função"
                      className="h-7 rounded-md border-2 border-amber-400 bg-amber-500/20 px-2 text-xs text-forest-foreground font-medium shadow-sm focus:outline-none"
                      value={simulacaoPapel}
                      onChange={(e) => setSimulacaoPapel(e.target.value)}
                    >
                      <option value="admin_empresa" className="bg-forest text-forest-foreground">Admin da empresa</option>
                      <option value="cortador" className="bg-forest text-forest-foreground">Cortador</option>
                      <option value="tratorista" className="bg-forest text-forest-foreground">Tratorista</option>
                      <option value="romaneador" className="bg-forest text-forest-foreground">Romaneador</option>
                      <option value="motorista" className="bg-forest text-forest-foreground">Motorista</option>
                      <option value="gerente_patio" className="bg-forest text-forest-foreground">Gerente de pátio</option>
                      <option value="gerente_escritorio" className="bg-forest text-forest-foreground">Gerente de escritório</option>
                      <option value="engenheiro" className="bg-forest text-forest-foreground">Engenheiro Florestal</option>
                    </select>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
        <div className="ml-auto flex items-center gap-1 shrink-0">
          <EscolherAparencia />
          <Button size="icon" variant="ghost" aria-label="Este aparelho" title="Este aparelho" onClick={abrirAparelho} className="opacity-80">
            <Smartphone className="size-5" />
          </Button>
          <Dialog open={aparelhoAberto} onOpenChange={setAparelhoAberto}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Este aparelho</DialogTitle>
                <DialogDescription>O nome aparece nos registros de login e de operações feitos neste aparelho.</DialogDescription>
              </DialogHeader>
              <Input aria-label="Nome do aparelho" placeholder="Ex.: Tablet do pátio" value={nomeAp} maxLength={60} onChange={(e) => setNomeAp(e.target.value)} className="h-11" />
              <p className="text-sm text-muted-foreground">Modelo detectado: {modeloAp || "…"}</p>
              <Button onClick={salvarAparelho}>Salvar</Button>
            </DialogContent>
          </Dialog>
          <Button size="icon" variant="ghost" aria-label="Sair" title="Sair" onClick={() => void sair()} className="opacity-80">
            <LogOut className="size-5" />
          </Button>
          <Button size="sm" variant="ghost" onClick={installation.install} disabled={installation.installed || installation.busy}>
            {installation.installed ? <Check /> : <Download />}
            {installation.installed ? "App instalado" : installation.busy ? "Instalando…" : "Instalar app"}
          </Button>
        </div>
        {isSuperAdmin && (empresas.data ?? []).some((e) => e.status === "pendente") && (
          <Link to="/usuarios" className="basis-full rounded-md bg-accent px-3 py-1.5 text-sm font-semibold text-accent-foreground">
            🔔 {(empresas.data ?? []).filter((e) => e.status === "pendente").length} novo(s) cadastro(s) aguardando liberação
          </Link>
        )}
      </header>
      <Dialog open={installation.helpOpen} onOpenChange={installation.setHelpOpen}>
        <DialogContent className="max-w-sm w-[calc(100%-2rem)] rounded-lg">
          <DialogHeader>
            <DialogTitle>Instalar Manejo Florestal</DialogTitle>
            <DialogDescription>
              {installation.preview
                ? "Abra o aplicativo publicado no navegador do celular para instalar."
                : installation.ios
                  ? "No Safari, toque em Compartilhar e depois em Adicionar à Tela de Início."
                  : "No menu do Chrome ou Edge, escolha Instalar aplicativo ou Adicionar à tela inicial. Se a opção não aparecer, abra o aplicativo conectado à internet e tente novamente."}
            </DialogDescription>
          </DialogHeader>
          {installation.preview && <Button asChild><a href="https://forest-sheet-romaneio.lovable.app" target="_blank" rel="noopener noreferrer">Abrir aplicativo</a></Button>}
        </DialogContent>
      </Dialog>
      <SyncStatus key={session.user.id + ":" + empresaSel} />
      {(isSuperAdmin ? empresaSel : empresaId) && <PrepararOffline key={session.user.id + ':' + (isSuperAdmin ? empresaSel : empresaId)} usuario={session.user.id} empresa={(isSuperAdmin ? empresaSel : empresaId)!} />}
      <main className="mx-auto max-w-3xl p-4">
        {manejo && (
          <nav aria-label="Manejo" className="no-print mb-4 flex flex-wrap gap-1 rounded-lg bg-muted p-1">
            {abasManejo.map((m) => {
              const ativo = pathname === m.to || pathname.startsWith(`${m.to}/`) || (m.to === "/romaneio" && pathname.startsWith("/historico"));
              return (
                <Link key={m.to} to={m.to} data-ativo={ativo} className="min-w-0 flex-1 rounded-md px-1 py-2 text-center text-xs leading-tight text-muted-foreground data-[ativo=true]:bg-background data-[ativo=true]:font-semibold data-[ativo=true]:text-foreground data-[ativo=true]:shadow-sm">
                  {m.label}
                </Link>
              );
            })}
          </nav>
        )}
        {!isSuperAdmin && situacao.data?.status === "demonstracao" && <AvisoDemonstracao s={situacao.data} />}
        <div className="mb-3 text-xs text-muted-foreground">Função: <strong>{papel === "sem_funcao" && estadoPermissoes !== "validado" ? "Aguardando validação" : nomePapel(papel)}</strong></div>
        {somenteLeitura && <p role="status" className="mb-3 rounded-md border p-2 text-sm">
          Modo consulta: você pode visualizar informações, registros e gerar relatórios, mas não alterar lançamentos nem reverter operações. O módulo Fiscal está liberado.
        </p>}
        {papel === "sem_funcao" ? (
          <div role="alert" className="rounded-xl border p-4 text-sm">
            {estadoPermissoes === "validado" ? "Sua conta ainda não tem uma função atribuída. Solicite ao administrador da empresa que defina seu cargo." : "Não foi possível validar seu acesso e não há permissões confirmadas neste aparelho. Conecte-se à internet para validar sua conta."}
          </div>
        ) : !acessoPermitido && pathname === "/" ? (
          <Navigate to={rotaInicial(papel)} replace />
        ) : !acessoPermitido ? (
          <div role="alert" className="rounded-xl border p-4 space-y-2 text-sm">
            <strong>Acesso restrito para {nomePapel(papel)}.</strong>
            <p>Esta página não faz parte das permissões do seu cargo.</p>
            <Link to={rotaInicial(papel)} className="text-primary underline">Voltar para minha área</Link>
          </div>
        ) : (
          <div key={empresaSel}>
            <Outlet />
          </div>
        )}
      </main>
      <nav className="no-print fixed bottom-0 inset-x-0 bg-card border-t z-20">
        <div className="mx-auto max-w-3xl grid" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
          {items.map(({ to, label, icon: Icon }) => (
            <Link
              key={to}
              to={to}
              activeOptions={{ exact: to === "/" }}
              data-manejo={to === "/base" && manejo}
              data-serraria={to === "/serraria" && serraria}
              className="flex min-w-0 flex-col items-center gap-0.5 px-0.5 py-2.5 text-center text-[11px] leading-tight text-muted-foreground data-[status=active]:text-primary data-[status=active]:font-semibold data-[manejo=true]:text-primary data-[manejo=true]:font-semibold data-[serraria=true]:text-primary data-[serraria=true]:font-semibold"
            >
              <Icon className="size-5" />
              {label}
            </Link>
          ))}
        </div>
        <div className="pb-1 text-center leading-none"><VersaoAplicativo /></div>
      </nav>
    </div>
  );
}
