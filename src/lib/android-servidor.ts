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
