import { describe, expect, it, vi } from "vitest";
import {
  origemAndroidAutenticada,
  origemAndroidPermitida,
  urlServidorAndroid,
} from "./android-servidor";

describe("transporte Android para funções de servidor", () => {
  it("usa somente o destino HTTPS autorizado e preserva a consulta", () => {
    expect(urlServidorAndroid("/_serverFn/abc?x=1")).toBe(
      "https://gestorflorestal.com.br/_serverFn/abc?x=1",
    );
    expect(() => urlServidorAndroid("https://outro.exemplo/_serverFn/abc")).toThrow();
    expect(() => urlServidorAndroid("qualquer://outro/_serverFn/abc")).toThrow();
    expect(() => urlServidorAndroid("/api/qualquer")).toThrow();
  });
  it("restringe CORS à origem do app e a funções de servidor", () => {
    const req = (origin: string, path = "/_serverFn/a", token = "Bearer abc") =>
      new Request(`https://gestorflorestal.com.br${path}`, {
        headers: { origin, authorization: token },
      });
    expect(origemAndroidPermitida(req("https://localhost"))).toBe(true);
    expect(origemAndroidAutenticada(req("capacitor://localhost"))).toBe(true);
    expect(origemAndroidPermitida(req("https://malicioso.exemplo"))).toBe(false);
    expect(origemAndroidPermitida(req("https://localhost", "/outro"))).toBe(false);
    expect(origemAndroidAutenticada(req("https://localhost", "/_serverFn/a", ""))).toBe(false);
  });
});

describe("falhas da chamada Android", () => {
  it("envia o bearer para URL absoluta e mostra HTTP 403", async () => {
    const { fetchServidorAndroid } = await import("./android-servidor");
    const enviar = vi.fn().mockResolvedValue(new Response(null, { status: 403 }));
    vi.stubGlobal("navigator", { onLine: true });
    vi.stubGlobal("fetch", enviar);
    try {
      await expect(
        fetchServidorAndroid("/_serverFn/abc", {
          headers: { Authorization: "Bearer token-teste" },
        }),
      ).rejects.toThrow("HTTP 403");
      expect(enviar).toHaveBeenCalledWith("https://gestorflorestal.com.br/_serverFn/abc", {
        headers: { Authorization: "Bearer token-teste" },
      });
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it("informa erro de rede ou CORS", async () => {
    const { fetchServidorAndroid } = await import("./android-servidor");
    vi.stubGlobal("navigator", { onLine: true });
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    try {
      await expect(fetchServidorAndroid("/_serverFn/abc")).rejects.toThrow(
        "Falha de rede ou CORS: Failed to fetch",
      );
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
