import { describe, expect, it } from "vitest";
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
