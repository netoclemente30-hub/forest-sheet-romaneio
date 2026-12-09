import { describe, expect, it } from "vitest";
import { backupTorasVirtuais, exportarVirtuaisSinaflor, proximaSecao, sugerirToraVirtual, volumeDisponivelParaProjecao } from "./toras-virtuais";

describe("toras virtuais", () => {
  it("aceita projeção de 150% e rejeita valores fora do intervalo", () => {
    const arvore = { numero: 1, autex: "A", nome_vulgar: "Ipê", nome_cientifico: null, volume: 10, dap: 50, altura: 20 };
    const fisica = { arvore: 1, autex: "A", secao: "A", volume: 2, d_topo1: 40, d_topo2: 42, d_pe1: 45, d_pe2: 46, comprimento: 5 };
    const virtual = sugerirToraVirtual(arvore, [fisica], [], 150, "empresa")!;
    expect(virtual.percentualProjetado).toBe(150);
    [virtual.dTopo1, virtual.dTopo2, virtual.dPe1, virtual.dPe2].forEach((d, i) => {
      expect(d).toBeLessThan([40, 42, 45, 46][i]!);
      expect(d).toBeCloseTo([38, 39.9, 42.75, 43.7][i]!, 3);
    });
    expect(volumeDisponivelParaProjecao(10, 150, 2)).toBe(13);
    expect(() => sugerirToraVirtual(arvore, [fisica], [], 151, "empresa")).toThrow(/150/);
    expect(() => sugerirToraVirtual(arvore, [fisica], [], NaN, "empresa")).toThrow(/150/);
  });
  it("exporta cópia integral das simulações sem misturar empresas", async () => {
    const arvore = { numero: 1, autex: "A", nome_vulgar: "Ipê", nome_cientifico: null, volume: 10, dap: 50, altura: 20 };
    const fisica = { arvore: 1, autex: "A", secao: "A", volume: 2, d_topo1: 40, d_topo2: 42, d_pe1: 45, d_pe2: 46, comprimento: 5 };
    const virtual = sugerirToraVirtual(arvore, [fisica], [], 150, "empresa")!;
    const arquivo = backupTorasVirtuais("empresa", "A", [virtual]);
    const texto = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = () => reject(reader.error); reader.readAsText(arquivo.blob); });
    expect(JSON.parse(texto)).toMatchObject({ formato: "gestor-florestal-toras-virtuais", versao: 1, empresaId: "empresa", autex: "A", toras: [virtual] });
    expect(() => backupTorasVirtuais("outra", "A", [virtual])).toThrow();
  });
  it("continua a sequência física", () => {
    expect(proximaSecao(["A", "E"])).toBe("F");
    expect(proximaSecao(["Z"])).toBe("AA");
    expect(proximaSecao(["Z", "AA"])).toBe("AB");
  });
  it("calcula apenas o complemento para o aproveitamento projetado", () => {
    expect(volumeDisponivelParaProjecao(10, 80, 3, 2)).toBe(3);
    expect(volumeDisponivelParaProjecao(10, 50, 6)).toBe(0);
  });
  it("cria uma seção estimada sem mutar a tora física", () => {
    const fisica = { arvore: 1, autex: "A", secao: "E", volume: 2, d_topo1: 40, d_topo2: 40, d_pe1: 45, d_pe2: 45, comprimento: 5 };
    const virtual = sugerirToraVirtual({ numero: 1, autex: "A", nome_vulgar: "Ipê", nome_cientifico: null, volume: 10, dap: 50, altura: 20 }, [fisica], [], 60, "empresa");
    expect(virtual).toMatchObject({ secao: "F", percentualProjetado: 60 });
    expect(virtual!.dTopo1).toBeLessThan(fisica.d_topo1);
    expect(virtual!.dTopo2).toBeLessThan(fisica.d_topo2);
    expect(virtual!.dPe1).toBeLessThan(fisica.d_pe1);
    expect(virtual!.dPe2).toBeLessThan(fisica.d_pe2);
    expect(virtual!.volumeProjetado).toBeLessThan(4);
    expect(fisica.secao).toBe("E");
  });
  it("gera CSV de estimativas no formato de traçamento e impede duplicidade", async () => {
    const fisica = { arvore: 1, autex: "A", secao: null, volume: 2, d_topo1: 40, d_topo2: 40, d_pe1: 45, d_pe2: 45, comprimento: 5 };
    const v = sugerirToraVirtual({ numero: 1, autex: "A", nome_vulgar: "Ipê", nome_cientifico: null, volume: 10, dap: 50, altura: 20 }, [fisica], [], 60, "empresa")!;
    const arquivo = exportarVirtuaisSinaflor([v], "empresa", "A");
    expect(arquivo.nome).toContain("estimativas_virtuais");
    const conteudo = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = () => reject(reader.error); reader.readAsText(arquivo.blob); });
    expect(conteudo).toContain("Nº Árvore;Secção;Diâmetro 1 (m);Diâmetro 2 (m);Comprimento (m)\r\n1;A;");
    expect(() => exportarVirtuaisSinaflor([v, v], "empresa", "A")).toThrow(/duplicada/);
    expect(() => exportarVirtuaisSinaflor([v], "outra", "A")).toThrow();
  });
  it("exige medidas da seção imediatamente anterior", () => {
    const arvore = { numero: 1, autex: "A", nome_vulgar: "Ipê", nome_cientifico: null, volume: 10, dap: 50, altura: 20 };
    expect(() => sugerirToraVirtual(arvore, [], [], 60, "empresa")).toThrow(/seção anterior/);
    expect(() => sugerirToraVirtual(arvore, [{ arvore: 1, autex: "A", secao: "A", volume: 1, d_topo1: null, d_topo2: 40, d_pe1: 45, d_pe2: 45, comprimento: 5 }], [], 60, "empresa")).toThrow(/quatro diâmetros/);
  });
});
