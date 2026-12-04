import { describe, expect, it } from "vitest";
import "fake-indexeddb/auto";
import { kml as lerKml } from "@tmcw/togeojson";
import { unzipSync, strFromU8 } from "fflate";
import type { Polygon } from "geojson";
import { parseCoordenada, formatarDMS } from "./gis";
import { censoSchema, observacoesDe, type Censo } from "./inventario";
import { vazio, validarEstado, type Estado } from "./projeto";
import {
  previaTabela,
  lerObservacoes,
  linhasInventario,
  csvInventario,
  kmlProjeto,
  kmzProjeto,
  exportarGeo,
} from "./intercambio";
import { lerEstado, salvarEstado } from "./banco";

const arvore: Censo = {
  ut: "ut1",
  numeroArvore: "1",
  faixaPicada: "1",
  especieId: "E1",
  dapCm: 60,
  alturaComercialM: 20,
  qualidadeFuste: 1,
  cipos: false,
  ocoAparente: false,
  destinacao: "CORTE",
  latitude: -10.5,
  longitude: -63.2,
};
const pol: Polygon = {
  type: "Polygon",
  coordinates: [
    [
      [-64, -11],
      [-62, -11],
      [-62, -9],
      [-64, -9],
      [-64, -11],
    ],
  ],
};
function estado(censo: Censo[] = [arvore]): Estado {
  return {
    ...vazio(),
    clientes: [{ id: "c", nome: "Cliente" }],
    propriedades: [{ id: "f", clienteId: "c", nome: "Fazenda" }],
    projetos: [
      {
        id: "p",
        propriedadeId: "f",
        nome: "Projeto <A&B>",
        tipo: "POA",
        zona: 20,
        hemisferio: "S",
        intensidadeMax: 20,
        percentualSementes: 50,
      },
    ],
    uts: [{ id: "ut1", projetoId: "p", nome: "UT 01", areaHa: 100 }],
    especies: [
      {
        projetoId: "p",
        codigo: "E1",
        nomePopular: "Cupiúba",
        nomeCientifico: "Goupia glabra",
        dmcCm: 50,
        fatorForma: 0.7,
        statusLegal: "COMERCIAL",
      },
      {
        projetoId: "p",
        codigo: "E2",
        nomePopular: "Jatobá",
        nomeCientifico: "Hymenaea courbaril",
        dmcCm: 50,
        fatorForma: 0.7,
        statusLegal: "COMERCIAL",
      },
    ],
    censo: censo.map((a) => ({ ...a, projetoId: "p" })),
    camadas: [
      {
        id: "cam",
        projetoId: "p",
        tipo: "UTs",
        ut: "ut1",
        geojson: {
          type: "FeatureCollection",
          features: [{ type: "Feature", properties: {}, geometry: pol }],
        },
      },
    ],
  };
}

describe("coordenadas DD/DMS", () => {
  it("lê graus decimais com ponto, vírgula, sinal ou hemisfério", () => {
    expect(parseCoordenada("-10,5", "lat")).toBe(-10.5);
    expect(parseCoordenada("10.5 S", "lat")).toBe(-10.5);
    expect(parseCoordenada(-63.2, "lon")).toBe(-63.2);
    expect(parseCoordenada("63,2 O", "lon")).toBe(-63.2);
  });
  it("lê graus, minutos e segundos em formatos de campo", () => {
    expect(parseCoordenada(`10°30'00"S`, "lat")).toBeCloseTo(-10.5, 10);
    expect(parseCoordenada("S 10 30 0", "lat")).toBeCloseTo(-10.5, 10);
    expect(parseCoordenada("-63:12:00", "lon")).toBeCloseTo(-63.2, 10);
    expect(parseCoordenada("63° 12,5' W", "lon")).toBeCloseTo(-(63 + 12.5 / 60), 10);
  });
  it("recusa hemisfério trocado, minutos inválidos, fora do intervalo e vazio", () => {
    expect(() => parseCoordenada("10°30'S", "lon")).toThrow(/hemisfério/);
    expect(() => parseCoordenada("10°61'S", "lat")).toThrow(/minutos/);
    expect(() => parseCoordenada("91", "lat")).toThrow(/intervalo/);
    expect(() => parseCoordenada("-10°30'S", "lat")).toThrow(/sinal ou hemisfério/);
    expect(() => parseCoordenada("", "lat")).toThrow(/não informada/);
    expect(() => parseCoordenada("abc", "lat")).toThrow();
  });
  it("formata GMS e volta ao mesmo valor", () => {
    expect(formatarDMS(-10.5, "lat")).toBe(`10°30'00.00"S`);
    expect(formatarDMS(-63.2, "lon")).toBe(`63°12'00.00"W`);
    expect(formatarDMS(-9.9999999, "lat")).toBe(`10°00'00.00"S`);
    expect(parseCoordenada(formatarDMS(-10.123456, "lat", 4), "lat")).toBeCloseTo(-10.123456, 6);
  });
});

describe("observações múltiplas e classificação separada", () => {
  it("aceita várias observações juntas sem mudar a classificação florestal", () => {
    const a = censoSchema.parse({
      ...arvore,
      observacoes: ["OCO", "CIPO", "CAIDA_EMPLAQUETADA", "MEDIDA_BAIXA"],
      plaqueta: "P-77",
      alturaMedicaoM: 0.8,
      destinacao: "REMANESCENTE",
    });
    expect(a.destinacao).toBe("REMANESCENTE");
    expect(observacoesDe(a)).toEqual(["OCO", "CIPO", "CAIDA_EMPLAQUETADA", "MEDIDA_BAIXA"]);
  });
  it("árvore caída exige plaqueta e medida baixa exige DAP manual", () => {
    expect(() => censoSchema.parse({ ...arvore, observacoes: ["CAIDA_EMPLAQUETADA"] })).toThrow(
      /plaqueta/,
    );
    const { dapCm: _, ...semDap } = arvore;
    expect(() =>
      censoSchema.parse({ ...semDap, capCm: 188.5, observacoes: ["MEDIDA_BAIXA"] }),
    ).toThrow(/DAP informado manualmente/);
    expect(() => censoSchema.parse({ ...arvore, plaqueta: "P-1" })).toThrow(/Plaqueta só/);
    expect(() =>
      censoSchema.parse({ ...arvore, observacoes: ["MEDIDA_BAIXA"], alturaMedicaoM: 1.5 }),
    ).toThrow();
  });
  it("fichas antigas (só cipó/oco) continuam válidas e viram observações", () => {
    const antiga = censoSchema.parse({ ...arvore, cipos: true, ocoAparente: true });
    expect(antiga.observacoes).toBeUndefined();
    expect(observacoesDe(antiga)).toEqual(["OCO", "CIPO"]);
  });
  it("lê lista de observações de planilha e recusa termo desconhecido", () => {
    expect(lerObservacoes("Cipó; oco / árvore caída + medida baixa")).toEqual([
      "OCO",
      "CIPO",
      "CAIDA_EMPLAQUETADA",
      "MEDIDA_BAIXA",
    ]);
    expect(lerObservacoes("")).toEqual([]);
    expect(() => lerObservacoes("torta")).toThrow(/desconhecida/);
  });
});

describe("importação por código e inventário", () => {
  const s = estado([]);
  const ctx = { especies: s.especies, uts: s.uts };
  it("importa espécies por código com cabeçalhos em português e status normalizado", async () => {
    const csv =
      "Código;Nome Popular;Nome Científico;DMC (cm);Fator de Forma;Status\n101;Ipê;Handroanthus sp.;50;0,7;comercial\n102;Castanheira;Bertholletia excelsa;50;0,7;Proibida\n;Sem código;X y;50;0,7;comercial";
    const pre = await previaTabela(csv, "especies", s.projetos[0]!);
    expect(pre.dados).toEqual([
      {
        codigo: "101",
        nomePopular: "Ipê",
        nomeCientifico: "Handroanthus sp.",
        dmcCm: 50,
        fatorForma: 0.7,
        statusLegal: "COMERCIAL",
      },
      {
        codigo: "102",
        nomePopular: "Castanheira",
        nomeCientifico: "Bertholletia excelsa",
        dmcCm: 50,
        fatorForma: 0.7,
        statusLegal: "PROIBIDA_IMUNE",
      },
    ]);
    expect(pre.erros).toHaveLength(1);
    expect(pre.erros[0]).toMatch(/^Linha 4:/);
  });
  it("importa inventário por código ou nome da espécie, com GMS, observações e UT por nome", async () => {
    const linhas = [
      {
        UT: "UT 01",
        Faixa: "3",
        Árvore: "10",
        Código: "E2",
        DAP: "70,5",
        "Altura comercial": 18,
        QF: 2,
        Observações: "oco; cipó",
        Classificação: "Porta-semente",
        Latitude: `10°30'00"S`,
        Longitude: `63°12'00"W`,
      },
      {
        UT: "ut1",
        Faixa: "3",
        Árvore: "11",
        Espécie: "cupiuba",
        DAP: 55,
        "Altura comercial": 15,
        QF: 1,
        Obs: "caída",
        Plaqueta: "P-9",
        Classificação: "remanescente",
        Latitude: "-10,4",
        Longitude: "-63,1",
      },
      {
        UT: "ut1",
        Faixa: "3",
        Árvore: "12",
        Espécie: "Inexistente",
        DAP: 55,
        "Altura comercial": 15,
        QF: 1,
        Classificação: "corte",
        Latitude: -10.4,
        Longitude: -63.1,
      },
      {
        UT: "ut1",
        Faixa: "3",
        Árvore: "13",
        Código: "E1",
        DAP: 55,
        "Altura comercial": 15,
        QF: 1,
        Obs: "caída",
        Classificação: "corte",
        Latitude: -10.4,
        Longitude: -63.1,
      },
    ];
    const pre = await previaTabela(JSON.stringify(linhas), "censo", s.projetos[0]!, ctx);
    expect(pre.erros).toHaveLength(2);
    expect(pre.erros[0]).toMatch(/Linha 4: .*não cadastrada/);
    expect(pre.erros[1]).toMatch(/Linha 5: .*plaqueta/);
    expect(pre.dados[0]).toMatchObject({
      ut: "ut1",
      numeroArvore: "10",
      especieId: "E2",
      dapCm: 70.5,
      cipos: true,
      ocoAparente: true,
      observacoes: ["OCO", "CIPO"],
      destinacao: "PORTA_SEMENTE",
    });
    expect(pre.dados[0]?.["latitude"]).toBeCloseTo(-10.5, 10);
    expect(pre.dados[0]?.["longitude"]).toBeCloseTo(-63.2, 10);
    expect(pre.dados[1]).toMatchObject({
      especieId: "E1",
      observacoes: ["CAIDA_EMPLAQUETADA"],
      plaqueta: "P-9",
      destinacao: "REMANESCENTE",
      cipos: false,
    });
    const novo = {
      ...s,
      censo: pre.dados.map((d) => ({ ...d, projetoId: "p" }) as Estado["censo"][number]),
    };
    expect(() => validarEstado(novo)).not.toThrow();
  });
  it("lê planilha Excel binária", async () => {
    const XLSX = await import("xlsx");
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.aoa_to_sheet([
        ["Código", "Nome popular", "Nome científico", "DMC", "FF", "Status"],
        [7, "Angelim", "Dinizia excelsa", 50, 0.7, "Comercial"],
      ]),
      "Especies",
    );
    const buf = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
    const pre = await previaTabela(buf, "especies", s.projetos[0]!);
    expect(pre.erros).toEqual([]);
    expect(pre.dados[0]).toMatchObject({ codigo: "7", nomePopular: "Angelim" });
  });
});

describe("exportações offline", () => {
  const s = estado([
    { ...arvore, observacoes: ["OCO", "CAIDA_EMPLAQUETADA"], ocoAparente: true, plaqueta: "P-<1>" },
    {
      ...arvore,
      numeroArvore: "2",
      especieId: "E2",
      destinacao: "PORTA_SEMENTE",
      latitude: -10.4,
      longitude: -63.1,
    },
  ]);
  it("CSV traz observações e classificação em colunas separadas, com DD, GMS e UTM", () => {
    const linhas = linhasInventario(s, s.projetos[0]!);
    const cab = linhas[0]!;
    const l = linhas[1]!;
    expect(l[cab.indexOf("Observações")]).toBe("Oco; Árvore caída (emplaquetada)");
    expect(l[cab.indexOf("Classificação florestal")]).toBe("Corte");
    expect(l[cab.indexOf("Plaqueta")]).toBe("P-<1>");
    expect(l[cab.indexOf("Latitude (DD)")]).toBe(-10.5);
    expect(l[cab.indexOf("Latitude (GMS)")]).toBe(`10°30'00.00"S`);
    expect(l[cab.indexOf("Zona UTM")]).toBe("20S");
    expect(Number(l[cab.indexOf("UTM E (m)")])).toBeGreaterThan(100000);
    const csv = csvInventario(s, s.projetos[0]!);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv.split("\r\n")).toHaveLength(3);
  });
  it("KML é válido, escapa texto e preserva pontos, polígono e atributos", () => {
    const texto = kmlProjeto(s, "p");
    const doc = new DOMParser().parseFromString(texto, "application/xml");
    expect(doc.querySelector("parsererror")).toBeNull();
    const fc = lerKml(doc);
    const pontos = fc.features.filter((f) => f.geometry?.type === "Point");
    expect(pontos).toHaveLength(2);
    expect(fc.features.filter((f) => f.geometry?.type === "Polygon")).toHaveLength(1);
    expect((pontos[0]!.geometry as { coordinates: number[] }).coordinates.slice(0, 2)).toEqual([
      -63.2, -10.5,
    ]);
    expect(pontos[0]!.properties).toMatchObject({
      name: "1",
      Plaqueta: "P-<1>",
      "Classificação florestal": "Corte",
      Observações: "Oco; Árvore caída (emplaquetada)",
    });
    expect(pontos[1]!.properties).toMatchObject({
      "Classificação florestal": "Porta-semente",
      Observações: "",
    });
  });
  it("KMZ é um zip com doc.kml idêntico ao KML", async () => {
    const arquivos = unzipSync(await kmzProjeto(s, "p"));
    expect(Object.keys(arquivos)).toEqual(["doc.kml"]);
    expect(strFromU8(arquivos["doc.kml"]!)).toBe(kmlProjeto(s, "p"));
  });
  it("GeoJSON leva observações, plaqueta e classificação de cada árvore", () => {
    const pontos = exportarGeo(s, "p").features.filter((f) => f.geometry.type === "Point");
    expect(pontos[0]!.properties).toMatchObject({
      observacoes: ["OCO", "CAIDA_EMPLAQUETADA"],
      plaqueta: "P-<1>",
      destinacao: "CORTE",
    });
  });
  it("os novos campos sobrevivem ao salvar e reabrir no IndexedDB offline", async () => {
    const salvo = await salvarEstado(s);
    const lido = await lerEstado();
    expect(lido.revisao).toBe(salvo.revisao);
    expect(lido.censo[0]).toMatchObject({
      observacoes: ["OCO", "CAIDA_EMPLAQUETADA"],
      plaqueta: "P-<1>",
      destinacao: "CORTE",
    });
  });
});
