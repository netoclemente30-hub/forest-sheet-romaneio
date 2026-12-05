import { supabase } from "@/integrations/supabase/client";
import type { PacoteSerrado } from "./madeira-serrada";
import { comPrazo, erroDeRede, redeDisponivel } from "./offline/conexao";
import { consultarFichaSerrada, UUID_RASTREIO, type FichaSerrada } from "./rastreabilidade-serrada";

/** A label whose QR was published and whose public sheet was read without sign-in. */
export type EtiquetaValidada = {
  v: 1;
  empresa: string;
  publicoId: string;
  validadaEm: string;
  pacote: PacoteSerrado;
  /** False when the device could not keep the copy: offline reprint will not be available. */
  armazenada: boolean;
};

export type MotivoQrPacote =
  "empresa" | "pendente" | "offline" | "permissao" | "publicacao" | "consulta" | "divergente";

export class ErroQrPacote extends Error {
  constructor(
    readonly motivo: MotivoQrPacote,
    mensagem: string,
  ) {
    super(mensagem);
    this.name = "ErroQrPacote";
  }
}

export type DepsQrPacote = {
  online: () => boolean;
  /** Idempotent server publication: returns the package's existing token when already published. */
  publicar: (empresa: string, pacoteId: string) => Promise<unknown>;
  /** Public sheet lookup WITHOUT the user's session. */
  consultar: (token: string, signal: AbortSignal) => Promise<FichaSerrada | null>;
};

const PRAZO = 15000;
const depsPadrao: DepsQrPacote = {
  online: redeDisponivel,
  publicar: async (empresa, pacoteId) => {
    const { data, error } = await comPrazo(
      supabase
        .rpc("publicar_rastreabilidade_serrada", {
          _empresa: empresa,
          _tipo: "pacote",
          _id: pacoteId,
        })
        .abortSignal(AbortSignal.timeout(PRAZO)),
      PRAZO,
    );
    if (error) throw error;
    return data;
  },
  consultar: consultarFichaSerrada,
};

const chave = (empresa: string, id: string) =>
  `etiqueta-pacote-validada:v1:${empresa}:${id}`.toLowerCase();
const igual = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** A token is usable only when it is a real public code, never the package's own id. */
export function tokenPacoteValido(token: unknown, pacoteId: string): token is string {
  return typeof token === "string" && UUID_RASTREIO.test(token) && !igual(token, pacoteId);
}

const totais = (itens: { total_pecas: number; volume_m3: number }[]) => ({
  pecas: itens.reduce((n, i) => n + Number(i.total_pecas), 0),
  volume: itens.reduce((n, i) => n + Number(i.volume_m3), 0),
});

/** The public sheet must be this very package, as synchronized: number, pieces and volume. */
export function fichaConfere(ficha: FichaSerrada, pacote: PacoteSerrado): boolean {
  const publico = ficha.pacotes[0];
  if (ficha.tipo !== "pacote" || ficha.pacotes.length !== 1 || !publico) return false;
  if (String(publico.numero).trim() !== pacote.numero.trim()) return false;
  if (!Array.isArray(publico.itens)) return false;
  const a = totais(publico.itens);
  const b = totais(pacote.itens);
  return a.pecas === b.pecas && Math.abs(a.volume - b.volume) < 0.0005;
}

/**
 * Stored validated label of this company's package. A copy from another company, with an invalid
 * token or superseded by the server's current token is never returned.
 */
export function lerEtiquetaValidada(
  empresa: string,
  pacoteId: string,
  publicoAtual?: string | null,
): EtiquetaValidada | null {
  try {
    const r: EtiquetaValidada | null = JSON.parse(
      localStorage.getItem(chave(empresa, pacoteId)) ?? "null",
    );
    if (
      r?.v === 1 &&
      r.empresa === empresa &&
      r.pacote?.id === pacoteId &&
      r.pacote.empresa_id === empresa &&
      Array.isArray(r.pacote.itens) &&
      tokenPacoteValido(r.publicoId, pacoteId) &&
      r.pacote.publico_id === r.publicoId &&
      (!publicoAtual || igual(publicoAtual, r.publicoId))
    )
      return { ...r, armazenada: true };
  } catch {
    /* cópia indisponível */
  }
  return null;
}

const emAndamento = new Map<string, Promise<EtiquetaValidada>>();

/**
 * Releases the package QR only online: the package must be synchronized, its public sheet is
 * published (idempotent, the token never changes) and then really read without sign-in.
 * Nothing is created on failure, so retrying is always safe.
 */
export function validarQrPacote(
  empresa: string,
  pacote: PacoteSerrado,
  podePublicar: boolean,
  deps: DepsQrPacote = depsPadrao,
): Promise<EtiquetaValidada> {
  const k = chave(empresa, pacote.id);
  const atual = emAndamento.get(k);
  if (atual) return atual;
  const tarefa = validar(empresa, pacote, podePublicar, deps).finally(() => emAndamento.delete(k));
  emAndamento.set(k, tarefa);
  return tarefa;
}

async function validar(
  empresa: string,
  pacote: PacoteSerrado,
  podePublicar: boolean,
  deps: DepsQrPacote,
): Promise<EtiquetaValidada> {
  if (!empresa || pacote.empresa_id !== empresa)
    throw new ErroQrPacote("empresa", "Este pacote não pertence à empresa selecionada.");
  if (pacote.fila_id)
    throw new ErroQrPacote(
      "pendente",
      pacote.erro_fila
        ? "Este pacote não sincronizou. Corrija o erro de envio antes de gerar o QR."
        : "Este pacote ainda não foi enviado. Aguarde a sincronização para gerar o QR.",
    );
  if (!deps.online())
    throw new ErroQrPacote("offline", "Sem internet. O QR do pacote só é gerado com conexão.");

  let token: unknown;
  if (podePublicar) {
    try {
      token = await deps.publicar(empresa, pacote.id);
    } catch (e) {
      if (erroDeRede(e))
        throw new ErroQrPacote(
          "offline",
          "Não foi possível falar com o servidor. Confira a internet e tente novamente.",
        );
      const detalhe = (e as { message?: string } | null)?.message;
      throw new ErroQrPacote(
        "publicacao",
        `Não foi possível publicar a ficha do pacote${detalhe ? `: ${detalhe}` : "."}`,
      );
    }
  } else if (pacote.publico_id) token = pacote.publico_id;
  else
    throw new ErroQrPacote(
      "permissao",
      "Seu acesso não permite publicar a ficha deste pacote. Peça a quem opera a serraria.",
    );
  if (!tokenPacoteValido(token, pacote.id))
    throw new ErroQrPacote("publicacao", "O servidor não devolveu um código público válido.");

  let ficha: FichaSerrada | null;
  try {
    ficha = await deps.consultar(token, AbortSignal.timeout(PRAZO));
  } catch {
    throw new ErroQrPacote(
      "consulta",
      "A ficha foi publicada, mas a consulta pública não respondeu. Tente novamente.",
    );
  }
  if (!ficha)
    throw new ErroQrPacote(
      "consulta",
      "A consulta pública não encontrou a ficha deste pacote. Tente novamente.",
    );
  if (!fichaConfere(ficha, pacote))
    throw new ErroQrPacote(
      "divergente",
      "A ficha pública não corresponde a este pacote. Atualize a lista e tente novamente.",
    );

  const { fila_id: _f, erro_fila: _e, ...limpo } = pacote;
  const registro: EtiquetaValidada = {
    v: 1,
    empresa,
    publicoId: token,
    validadaEm: new Date().toISOString(),
    pacote: { ...limpo, publico_id: token },
    armazenada: true,
  };
  try {
    localStorage.setItem(chave(empresa, pacote.id), JSON.stringify(registro));
  } catch {
    registro.armazenada = false;
  }
  return registro;
}
