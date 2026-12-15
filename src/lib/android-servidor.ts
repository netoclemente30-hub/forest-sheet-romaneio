/** Somente requisições de funções de servidor são enviadas ao serviço web. */
export const ORIGEM_SERVIDOR = "https://gestorflorestal.com.br";
const ORIGENS_APLICATIVO = new Set([
  "https://localhost",
  "http://localhost",
  "capacitor://localhost",
]);

export function origemAndroidAutenticada(request: Request): boolean {
  return (
    ORIGENS_APLICATIVO.has(request.headers.get("origin") ?? "") &&
    /^Bearer\s+\S+$/i.test(request.headers.get("authorization") ?? "")
  );
}

export function origemAndroidPermitida(request: Request): boolean {
  return (
    ORIGENS_APLICATIVO.has(request.headers.get("origin") ?? "") &&
    new URL(request.url).pathname.startsWith("/_serverFn/")
  );
}

export function urlServidorAndroid(input: string): string {
  const url = new URL(input, "https://localhost");
  if (
    !url.pathname.startsWith("/_serverFn/") ||
    (url.origin !== "https://localhost" &&
      url.origin !== "http://localhost" &&
      !(url.protocol === "capacitor:" && url.hostname === "localhost"))
  )
    throw new Error("Destino da função de servidor inválido.");
  return `${ORIGEM_SERVIDOR}${url.pathname}${url.search}`;
}

/** Preserva o status HTTP para que falhas de sessão não pareçam schema ausente. */
export async function fetchServidorAndroid(input: string, init?: RequestInit): Promise<Response> {
  if (!navigator.onLine) throw new Error("Sem conexão com o servidor.");
  let resposta: Response;
  try {
    resposta = await fetch(urlServidorAndroid(input), init);
  } catch (erro) {
    const detalhe = erro instanceof Error ? erro.message : "falha desconhecida";
    throw new Error(`Falha de rede ou CORS: ${detalhe}`);
  }
  if (resposta.status === 401 || resposta.status === 403)
    throw new Error(`HTTP ${resposta.status}: acesso ao servidor negado.`);
  return resposta;
}
