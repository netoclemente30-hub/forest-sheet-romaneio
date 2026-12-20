export type PresencaStatus = "presente" | "meio_dia" | "falta_dia_todo" | "falta_justificada";
export type PresencaLocal = {
  id: string;
  empresaId: string;
  funcionarioId: string;
  funcionarioNome: string;
  colaboradorId?: string | null;
  data: string;
  turno: "08h" | "14h";
  status: PresencaStatus;
  justificativa: string | null;
  criadoEm: string;
  sincronizadaEm: string | null;
};
export type ColaboradorLocal = {
  id: string;
  empresaId: string;
  nome: string;
  funcao: string;
  equipe: string | null;
  observacoes: string | null;
  ativo: boolean;
  origem?: "financeiro" | "presenca";
  criadoEm: string;
  atualizadoEm: string;
};
export type FotoGeorreferenciada = {
  id: string;
  empresaId: string;
  autex: string;
  rastroId: string;
  blob: Blob; /** Cópia visual com coordenadas; blob permanece sempre o arquivo original. */
  blobMarcado?: Blob;
  nome: string;
  mimeType: string;
  lat: number;
  lng: number;
  utmZona: number | null;
  utmHemisferio: "N" | "S" | null;
  utmLeste: number | null;
  utmNorte: number | null;
  precisao: number | null;
  capturadaEm: string;
  arvoreNumero: number | null;
  especie: string | null;
  explanadaNome: string | null;
};

export type HistoricoPresencaLocal = {
  id: string;
  empresaId: string;
  presencaId: string;
  usuarioId: string;
  registradoEm: string;
  anterior: PresencaLocal | null;
  novo: PresencaLocal;
};

const DB = "gestor-florestal-campo-v1";
type Store = "presencas" | "fotos" | "tiles" | "colaboradores" | "historico_presencas";

function abrir(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined")
      return reject(new Error("IndexedDB não está disponível neste aparelho."));
    const req = indexedDB.open(DB, 3);
    req.onupgradeneeded = () => {
      for (const nome of ["presencas", "fotos", "tiles", "colaboradores", "historico_presencas"]) {
        if (!req.result.objectStoreNames.contains(nome))
          req.result.createObjectStore(nome, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () =>
      reject(req.error ?? new Error("Não foi possível abrir o armazenamento local."));
    req.onblocked = () => reject(new Error("Armazenamento local bloqueado por outra aba."));
  });
}

function transacionar<T>(
  store: Store,
  mode: IDBTransactionMode,
  executar: (s: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return abrir().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        let resultado: T;
        let erro: DOMException | null = null;
        const tx = db.transaction(store, mode);
        const req = executar(tx.objectStore(store));
        req.onsuccess = () => {
          resultado = req.result;
        };
        req.onerror = () => {
          erro = req.error;
        };
        tx.oncomplete = () => {
          db.close();
          resolve(resultado);
        };
        tx.onabort = tx.onerror = () => {
          db.close();
          reject(erro ?? tx.error ?? new Error("A gravação local falhou."));
        };
      }),
  );
}

export const guardarPresencaLocal = (registro: PresencaLocal) =>
  transacionar("presencas", "readwrite", (s) => s.put(registro));
/** Mantém o rascunho e seu histórico no mesmo commit local; não substitui auditoria no servidor. */
export async function guardarPresencaComHistorico(registro: PresencaLocal) {
  if (!registro.id || !registro.empresaId || !registro.funcionarioId)
    throw new Error("Identificação da presença incompleta.");
  const db = await abrir();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(["presencas", "historico_presencas"], "readwrite");
      const presencas = tx.objectStore("presencas");
      const historico = tx.objectStore("historico_presencas");
      const req = presencas.get(registro.id);
      req.onsuccess = () => {
        const anterior = (req.result as PresencaLocal | undefined) ?? null;
        if (anterior && anterior.empresaId !== registro.empresaId) {
          tx.abort();
          return;
        }
        const evento: HistoricoPresencaLocal = {
          id: crypto.randomUUID(),
          empresaId: registro.empresaId,
          presencaId: registro.id,
          usuarioId: registro.funcionarioId,
          registradoEm: new Date().toISOString(),
          anterior,
          novo: registro,
        };
        historico.add(evento);
        presencas.put(registro);
      };
      tx.oncomplete = () => resolve();
      tx.onabort = tx.onerror = () =>
        reject(tx.error ?? new Error("Falha ao salvar presença e histórico."));
    });
  } finally {
    db.close();
  }
}
export const listarHistoricoPresencaLocal = async (empresaId: string, presencaId: string) =>
  (
    await transacionar<HistoricoPresencaLocal[]>("historico_presencas", "readonly", (s) =>
      s.getAll(),
    )
  )
    .filter((h) => h.empresaId === empresaId && h.presencaId === presencaId)
    .sort((a, b) => a.registradoEm.localeCompare(b.registradoEm));

// Mescla em uma única transação: um download nunca substitui edição pendente.
export async function mesclarPresencasRemotas(
  empresaId: string,
  usuarioId: string,
  remotas: PresencaLocal[],
) {
  const db = await abrir();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction("presencas", "readwrite");
      const store = tx.objectStore("presencas");
      const req = store.getAll();
      req.onsuccess = () => {
        const locais = req.result as PresencaLocal[];
        for (const remota of remotas) {
          if (remota.empresaId !== empresaId) continue;
          const conflito = locais.some(
            (local) =>
              !local.sincronizadaEm &&
              (local.id === remota.id ||
                (local.empresaId === empresaId &&
                  local.data === remota.data &&
                  local.turno === remota.turno &&
                  local.funcionarioNome === remota.funcionarioNome)),
          );
          if (
            !conflito &&
            !locais.some((local) => local.id === remota.id && local.empresaId !== empresaId)
          )
            store.put(remota);
        }
      };
      tx.oncomplete = () => resolve();
      tx.onabort = tx.onerror = () =>
        reject(tx.error ?? new Error("Falha ao atualizar presenças locais."));
    });
  } finally {
    db.close();
  }
}

// Uma edição feita durante o envio continua pendente, inclusive em outra aba.
export async function confirmarPresencaEnviada(enviada: PresencaLocal) {
  const db = await abrir();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction("presencas", "readwrite");
      const store = tx.objectStore("presencas");
      const req = store.get(enviada.id);
      req.onsuccess = () => {
        if (JSON.stringify(req.result) === JSON.stringify(enviada))
          store.put({ ...enviada, sincronizadaEm: new Date().toISOString() });
      };
      tx.oncomplete = () => resolve();
      tx.onabort = tx.onerror = () =>
        reject(tx.error ?? new Error("Falha ao confirmar presença local."));
    });
  } finally {
    db.close();
  }
}
export const guardarColaboradorLocal = (registro: ColaboradorLocal) =>
  transacionar("colaboradores", "readwrite", (s) => s.put(registro));
export async function sincronizarColaboradoresFinanceiros(
  empresaId: string,
  registros: ColaboradorLocal[],
) {
  const db = await abrir();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction("colaboradores", "readwrite");
    const store = tx.objectStore("colaboradores");
    const requisicao = store.getAll();
    requisicao.onsuccess = () => {
      const recebidos = new Set(registros.map((r) => r.id));
      const agora = new Date().toISOString();
      for (const anterior of requisicao.result as ColaboradorLocal[]) {
        if (
          anterior.empresaId === empresaId &&
          anterior.origem === "financeiro" &&
          !recebidos.has(anterior.id)
        ) {
          store.put({ ...anterior, ativo: false, atualizadoEm: agora });
        }
      }
      for (const registro of registros) store.put({ ...registro, empresaId, origem: "financeiro" });
    };
    requisicao.onerror = () =>
      reject(
        requisicao.error ?? new Error("Não foi possível sincronizar os colaboradores locais."),
      );
    tx.oncomplete = () => resolve();
    tx.onabort = tx.onerror = () =>
      reject(tx.error ?? new Error("Não foi possível sincronizar os colaboradores locais."));
  }).finally(() => db.close());
}
export const listarColaboradoresLocais = async (empresaId: string) =>
  (await transacionar<ColaboradorLocal[]>("colaboradores", "readonly", (s) => s.getAll()))
    .filter((p) => p.empresaId === empresaId)
    .sort((a, b) => Number(b.ativo) - Number(a.ativo) || a.nome.localeCompare(b.nome, "pt-BR"));
export const listarPresencasLocais = async (empresaId: string, funcionarioId: string) =>
  (await transacionar<PresencaLocal[]>("presencas", "readonly", (s) => s.getAll()))
    .filter((p) => p.empresaId === empresaId && p.funcionarioId === funcionarioId)
    .sort((a, b) => b.data.localeCompare(a.data) || a.turno.localeCompare(b.turno));
// A fila pendente continua vinculada ao usuário que a criou; registros da nuvem
// já confirmados podem ser consultados por outros usuários autorizados da empresa.
export const listarPresencasEmpresa = async (empresaId: string, usuarioId: string) =>
  (await transacionar<PresencaLocal[]>("presencas", "readonly", (s) => s.getAll()))
    .filter(
      (p) =>
        p.empresaId === empresaId && (Boolean(p.sincronizadaEm) || p.funcionarioId === usuarioId),
    )
    .sort((a, b) => b.data.localeCompare(a.data) || a.turno.localeCompare(b.turno));
export const guardarFotoLocal = (foto: FotoGeorreferenciada) =>
  transacionar("fotos", "readwrite", (s) => s.put(foto));
/** Verifica pendências da empresa no aparelho, inclusive de outros operadores. */
export const listarPresencasPendentesEmpresa = async (empresaId: string) =>
  (await transacionar<PresencaLocal[]>("presencas", "readonly", (s) => s.getAll())).filter(
    (p) => p.empresaId === empresaId && !p.sincronizadaEm,
  );
export const listarFotosRastro = async (empresaId: string, autex: string, rastroId: string) =>
  (await transacionar<FotoGeorreferenciada[]>("fotos", "readonly", (s) => s.getAll()))
    .filter((f) => f.empresaId === empresaId && f.autex === autex && f.rastroId === rastroId)
    .sort((a, b) => a.capturadaEm.localeCompare(b.capturadaEm));
export const listarFotosAutex = async (empresaId: string, autex: string) =>
  (await transacionar<FotoGeorreferenciada[]>("fotos", "readonly", (s) => s.getAll()))
    .filter((f) => f.empresaId === empresaId && f.autex === autex)
    .sort((a, b) => a.capturadaEm.localeCompare(b.capturadaEm));
export const listarFotosEmpresa = async (empresaId: string) =>
  (await transacionar<FotoGeorreferenciada[]>("fotos", "readonly", (s) => s.getAll()))
    .filter((f) => f.empresaId === empresaId)
    .sort((a, b) => a.capturadaEm.localeCompare(b.capturadaEm));
