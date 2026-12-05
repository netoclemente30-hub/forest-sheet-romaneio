import { describe, expect, it } from "vitest";
import { exportarVirtuaisSinaflor, proximaSecao, sugerirToraVirtual, volumeDisponivelParaProjecao } from "./toras-virtuais";

describe("toras virtuais", () => {
  it("continua a sequência física", () => {
    expect(proximaSecao(["A", "E"])).toBe("F");
    expect(proximaSecao(["Z"])).toBe("AA");
  });
  it("calcula apenas o complemento para o aproveitamento projetado", () => {
    expect(volumeDisponivelParaProjecao(10, 80, 3, 2)).toBe(3);
    expect(volumeDisponivelParaProjecao(10, 50, 6)).toBe(0);
  });
  it("cria uma seção estimada sem mutar a tora física", () => {
    const fisica = { arvore: 1, autex: "A", secao: "E", volume: 2, d_topo1: 40, d_topo2: 40, d_pe1: 45, d_pe2: 45, comprimento: 5 };
    const virtual = sugerirToraVirtual({ numero: 1, autex: "A", nome_vulgar: "Ipê", nome_cientifico: null, volume: 10, dap: 50, altura: 20 }, [fisica], [], 60, "empresa");
    expect(virtual).toMatchObject({ secao: "F", percentualProjetado: 60 });
    expect(virtual?.volumeProjetado).toBeCloseTo(4, 3);
    expect(fisica.secao).toBe("E");
  });
  it("gera CSV de estimativas no formato de traçamento e impede duplicidade", async () => {
    const v = sugerirToraVirtual({ numero: 1, autex: "A", nome_vulgar: "Ipê", nome_cientifico: null, volume: 10, dap: 50, altura: 20 }, [], [], 60, "empresa")!;
    const arquivo = exportarVirtuaisSinaflor([v], "empresa", "A");
    expect(arquivo.nome).toContain("estimativas_virtuais");
    const conteudo = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = () => reject(reader.error); reader.readAsText(arquivo.blob); });
    expect(conteudo).toContain("Nº Árvore;Secção;Diâmetro 1 (m);Diâmetro 2 (m);Comprimento (m)\r\n1;A;");
    expect(() => exportarVirtuaisSinaflor([v, v], "empresa", "A")).toThrow(/duplicada/);
    expect(() => exportarVirtuaisSinaflor([v], "outra", "A")).toThrow();
  });
});
