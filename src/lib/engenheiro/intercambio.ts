import {
  especieSchema,
  censoSchema,
  observacoesDe,
  OBSERVACOES,
  ROTULO_OBSERVACAO,
  ROTULO_CLASSIFICACAO,
  type Censo,
  type Especie,
  type Observacao,
} from "./inventario";
import { deUTM, paraUTM, parseCoordenada, formatarDMS } from "./gis";
import type { Geometry, Position } from "geojson";
import { avaliarCenso } from "./camadas";
import type { Estado, Projeto } from "./projeto";

async function lerTabela(conteudo: string | ArrayBuffer): Promise<Record<string, unknown>[]> {
  if (typeof conteudo === "string" && conteudo.trim().startsWith("[")) {
    const a: unknown = JSON.parse(conteudo);
    if (!Array.isArray(a) || a.some((v) => !v || typeof v !== "object" || Array.isArray(v)))
      throw new Error("JSON deve ser uma lista de registros.");
    return a;
  }
  const XLSX = await import("xlsx");
  const wb =
    typeof conteudo === "string"
      ? XLSX.read(conteudo, { type: "string", raw: true })
      : XLSX.read(conteudo, { type: "array" });
  const ws = wb.Sheets[wb.SheetNames[0]!]!;
  return XLSX.utils.sheet_to_json(ws, { defval: "" });
}
const numero = (v: unknown) => {
  if (typeof v === "number") return v;
  if (typeof v !== "string" || !v.trim()) return NaN;
  return Number(v.trim().replace(",", "."));
};
const chaveSimples = (v: unknown) =>
  String(v ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
const vazioCelula = (v: unknown) => v === undefined || v === null || v === "";
const bool = (v: unknown) => {
  const t = typeof v === "string" ? chaveSimples(v) : v;
  if (t === true || t === "true" || t === "1" || t === 1 || t === "sim" || t === "s" || t === "x")
    return true;
  if (t === false || t === "false" || t === "0" || t === 0 || t === "nao" || t === "n")
    return false;
  throw new Error("Booleano deve ser true/false ou sim/não.");
};
// Canonical field -> accepted spreadsheet headers (accents, case, spaces and units are ignored).
const COLUNAS_ESPECIE: Record<string, string[]> = {
  codigo: ["codigo", "cod", "codigoespecie", "codespecie", "codigodaespecie"],
  nomePopular: ["nomepopular", "nomevulgar", "nomecomum", "especie", "popular"],
  nomeCientifico: ["nomecientifico", "cientifico"],
  dmcCm: ["dmccm", "dmc"],
  fatorForma: ["fatorforma", "fatordeforma", "ff"],
  statusLegal: ["statuslegal", "status", "situacaolegal"],
  equacaoVolume: ["equacaovolume", "equacao"],
};
const COLUNAS_CENSO: Record<string, string[]> = {
  ut: ["ut", "utid", "unidadedetrabalho"],
  faixaPicada: ["faixapicada", "faixa", "picada", "linha"],
  numeroArvore: ["numeroarvore", "numerodaarvore", "narvore", "arvore", "numero", "placa"],
  especieId: [
    "especieid",
    "codigo",
    "codigoespecie",
    "codespecie",
    "codigodaespecie",
    "especie",
    "nomepopular",
    "nomevulgar",
    "nomecientifico",
  ],
  dapCm: ["dapcm", "dap"],
  capCm: ["capcm", "cap"],
  alturaComercialM: ["alturacomercialm", "alturacomercial", "altura", "hc"],
  qualidadeFuste: ["qualidadefuste", "qualidadedofuste", "qf", "fuste"],
  cipos: ["cipos", "cipo"],
  ocoAparente: ["ocoaparente", "oco"],
  observacoes: ["observacoes", "observacao", "obs"],
  plaqueta: ["plaqueta"],
  alturaMedicaoM: ["alturamedicaom", "alturamedicao", "alturadamedicao"],
  destinacao: ["destinacao", "classificacao", "classificacaoflorestal", "categoria"],
  latitude: ["latitude", "lat"],
  longitude: ["longitude", "long", "lon", "lng"],
  x: ["x", "este", "utme", "utmx"],
  y: ["y", "norte", "utmn", "utmy"],
  zona: ["zona", "fuso"],
};
/** Picks known columns by tolerant header; the first alias in the list wins. Unknown columns are ignored. */
function mapear(r: Record<string, unknown>, colunas: Record<string, string[]>) {
  const porChave = new Map(Object.entries(r).map(([k, v]) => [chaveSimples(k), v]));
  const saida: Record<string, unknown> = {};
  for (const [campo, nomes] of Object.entries(colunas)) {
    const achados = nomes.filter((n) => porChave.has(n));
    const comValor = achados.find((n) => !vazioCelula(porChave.get(n)));
    const nome = comValor ?? achados[0];
    if (nome !== undefined) saida[campo] = porChave.get(nome);
  }
  return saida;
}
const STATUS: Record<string, Especie["statusLegal"]> = {
  comercial: "COMERCIAL",
  proibidaimune: "PROIBIDA_IMUNE",
  proibida: "PROIBIDA_IMUNE",
  imune: "PROIBIDA_IMUNE",
  protegida: "PROIBIDA_IMUNE",
  rara: "RARA",
};
const DESTINOS: Record<string, Censo["destinacao"]> = {
  corte: "CORTE",
  portasemente: "PORTA_SEMENTE",
  portasementes: "PORTA_SEMENTE",
  matriz: "PORTA_SEMENTE",
  remanescente: "REMANESCENTE",
  proibidaapp: "PROIBIDA_APP",
  proibida: "PROIBIDA_APP",
  protegida: "PROIBIDA_APP",
  app: "PROIBIDA_APP",
};
export function lerObservacoes(v: unknown): Observacao[] {
  if (vazioCelula(v)) return [];
  const partes = Array.isArray(v) ? v : String(v).split(/[;,|/+]/);
  const lidas = partes
    .map((t) => chaveSimples(t))
    .filter(Boolean)
    .map((t): Observacao => {
      if (t === "oco" || t === "ocoaparente" || t === "oca") return "OCO";
      if (t === "cipo" || t === "cipos") return "CIPO";
      if (t.includes("caida") || t.includes("caido")) return "CAIDA_EMPLAQUETADA";
      if (t.includes("baixa")) return "MEDIDA_BAIXA";
      throw new Error(`Observação desconhecida: ${t}. Use oco, cipó, caída ou medida baixa.`);
    });
  return OBSERVACOES.filter((o) => lidas.includes(o));
}
export type ContextoImportacao = {
  especies?: Pick<Especie, "codigo" | "nomePopular" | "nomeCientifico">[];
  uts?: { id: string; nome: string }[];
};
/** Resolves a species cell by code first, then by an unambiguous popular or scientific name. */
function resolverEspecie(v: unknown, ctx: ContextoImportacao) {
  const texto = String(v ?? "").trim();
  const especies = ctx.especies ?? [];
  if (!texto || !especies.length || especies.some((e) => e.codigo === texto)) return texto;
  const alvo = chaveSimples(texto);
  const porCodigo = especies.filter((e) => chaveSimples(e.codigo) === alvo);
  if (porCodigo.length === 1) return porCodigo[0]!.codigo;
  const porNome = especies.filter(
    (e) => chaveSimples(e.nomePopular) === alvo || chaveSimples(e.nomeCientifico) === alvo,
  );
  if (porNome.length === 1) return porNome[0]!.codigo;
  if (porNome.length > 1) throw new Error(`Espécie "${texto}" é ambígua: informe o código.`);
  throw new Error(`Espécie "${texto}" não cadastrada: importe as espécies por código antes.`);
}
function resolverUt(v: unknown, ctx: ContextoImportacao) {
  const texto = String(v ?? "").trim();
  const uts = ctx.uts ?? [];
  if (!texto || uts.some((u) => u.id === texto)) return texto;
  const porNome = uts.filter((u) => chaveSimples(u.nome) === chaveSimples(texto));
  return porNome.length === 1 ? porNome[0]!.id : texto;
}
export async function previaTabela(
  conteudo: string | ArrayBuffer,
  tipo: "especies" | "censo",
  p: Projeto,
  ctx: ContextoImportacao = {},
) {
  const erros: string[] = [];
  const dados: Record<string, unknown>[] = [];
  (await lerTabela(conteudo)).forEach((bruto, i) => {
    try {
      if (tipo === "especies") {
        const r = mapear(bruto, COLUNAS_ESPECIE);
        const eq = r["equacaoVolume"];
        const entrada: Record<string, unknown> = {
          ...r,
          codigo: String(r["codigo"] ?? "").trim(),
          dmcCm: numero(r["dmcCm"]),
          fatorForma: numero(r["fatorForma"]),
          statusLegal: STATUS[chaveSimples(r["statusLegal"])] ?? r["statusLegal"],
        };
        if (vazioCelula(eq)) delete entrada["equacaoVolume"];
        else entrada["equacaoVolume"] = typeof eq === "string" ? JSON.parse(eq) : eq;
        dados.push(especieSchema.parse(entrada));
      } else {
        const r = mapear(bruto, COLUNAS_CENSO);
        const entrada: Record<string, unknown> = {
          ut: resolverUt(r["ut"], ctx),
          faixaPicada: String(r["faixaPicada"] ?? "").trim(),
          numeroArvore: String(r["numeroArvore"] ?? "").trim(),
          especieId: resolverEspecie(r["especieId"], ctx),
          destinacao: DESTINOS[chaveSimples(r["destinacao"])] ?? r["destinacao"],
        };
        for (const k of ["dapCm", "capCm", "alturaMedicaoM"])
          if (!vazioCelula(r[k])) entrada[k] = numero(r[k]);
        for (const k of ["alturaComercialM", "qualidadeFuste"]) entrada[k] = numero(r[k]);
        const obs = lerObservacoes(r["observacoes"]);
        const cipos = (vazioCelula(r["cipos"]) ? false : bool(r["cipos"])) || obs.includes("CIPO");
        const oco =
          (vazioCelula(r["ocoAparente"]) ? false : bool(r["ocoAparente"])) || obs.includes("OCO");
        entrada["cipos"] = cipos;
        entrada["ocoAparente"] = oco;
        const todas = observacoesDe({ cipos, ocoAparente: oco, observacoes: obs });
        if (todas.length && (r["observacoes"] !== undefined || obs.length))
          entrada["observacoes"] = todas;
        if (!vazioCelula(r["plaqueta"])) entrada["plaqueta"] = String(r["plaqueta"]).trim();
        if (r["x"] !== undefined || r["y"] !== undefined) {
          if (!vazioCelula(r["latitude"]) || !vazioCelula(r["longitude"]))
            throw new Error("Escolha UTM ou Lat/Lon, não ambos.");
          Object.assign(
            entrada,
            deUTM(
              numero(r["x"]),
              numero(r["y"]),
              vazioCelula(r["zona"]) ? p.zona : numero(r["zona"]),
              p.hemisferio,
            ),
          );
        } else {
          // Decimal degrees or DMS (10°30'00"S); both end up as WGS84 decimal degrees.
          entrada["latitude"] = parseCoordenada(r["latitude"] as string | number, "lat");
          entrada["longitude"] = parseCoordenada(r["longitude"] as string | number, "lon");
        }
        dados.push(censoSchema.parse(entrada));
      }
    } catch (e) {
      erros.push(`Linha ${i + 2}: ${mensagemErro(e)}`);
    }
  });
  if (!dados.length && !erros.length) erros.push("Arquivo sem registros.");
  return { dados, erros };
}
function mensagemErro(e: unknown) {
  const issues = (e as { issues?: { path?: (string | number)[]; message: string }[] })?.issues;
  if (Array.isArray(issues))
    return issues
      .map((i) => `${i.path?.length ? `${i.path.join(".")}: ` : ""}${i.message}`)
      .join("; ");
  return e instanceof Error ? e.message : String(e);
}
export const CABECALHO_IF100 = [
  "Número da Árvore",
  "Nome UPA",
  "UT",
  "Produto",
  "Nome Científico",
  "Nome Popular",
  "CAP (m)",
  "DAP (m)",
  "Altura Comercial (m)",
  "Categoria",
  "Qualidade do Fuste",
  "Volume (m³)",
  "Área Basal (m²)",
  "Latitude",
  "Longitude",
];
export function linhasIF100(
  s: Estado,
  p: Projeto,
  upa: string,
  produto: string,
  categorias: Record<Censo["destinacao"], string>,
) {
  if (!upa.trim() || !produto.trim() || Object.values(categorias).some((v) => !v.trim()))
    throw new Error("Informe UPA, produto e categorias conforme o manual do órgão.");
  const identificador = (v: string) => {
    if (!/^[A-Za-z0-9]{1,10}$/.test(v))
      throw new Error(
        "Árvore, UPA e UT devem conter até 10 caracteres alfanuméricos para o IF100.",
      );
    return v;
  };
  identificador(upa);
  const arredondar = (v: number) => Number(v.toFixed(4));
  return [
    CABECALHO_IF100,
    ...avaliarCenso(s, p.id).map((a) => {
      const e = s.especies.find((e) => e.projetoId === p.id && e.codigo === a.especieId)!;
      return [
        identificador(a.numeroArvore),
        upa,
        identificador(s.uts.find((u) => u.id === a.ut)!.nome),
        produto,
        e.nomeCientifico,
        e.nomePopular,
        arredondar((a.dapCm * Math.PI) / 100),
        arredondar(a.dapCm / 100),
        arredondar(a.alturaComercialM),
        categorias[a.destinacao],
        a.qualidadeFuste,
        arredondar(a.volume),
        arredondar(a.areaBasal),
        a.latitude,
        a.longitude,
      ];
    }),
  ];
}
// The official IF100 manual specifies ISO-8859-1; reject lossy substitutions.
export function csvIF100(linhas: (string | number)[][]): Uint8Array<ArrayBuffer> {
  const texto = csvSeguro(linhas);
  const bytes = new Uint8Array(texto.length);
  for (let i = 0; i < texto.length; i++) {
    const n = texto.charCodeAt(i);
    if (n > 255)
      throw new Error(
        "CSV IF100 exige ISO-8859-1: remova caracteres não representáveis, como emojis.",
      );
    bytes[i] = n;
  }
  return bytes;
}
export function csvSeguro(linhas: (string | number)[][]) {
  return linhas
    .map((l) =>
      l
        .map((v) => {
          const t = typeof v === "number" ? String(v).replace(".", ",") : String(v);
          const seguro = typeof v === "string" && /^[\s]*[=+@-]/.test(t) ? "'" + t : t;
          return '"' + seguro.replaceAll('"', '""') + '"';
        })
        .join(";"),
    )
    .join("\r\n");
}
export async function excel(linhas: (string | number)[][]) {
  const XLSX = await import("xlsx");
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(linhas);
  ws["!cols"] = CABECALHO_IF100.map(() => ({ wch: 22 }));
  XLSX.utils.book_append_sheet(wb, ws, "Inventario 100%");
  return XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
}
export function exportarGeo(s: Estado, pid: string) {
  return {
    type: "FeatureCollection",
    features: [
      ...s.camadas
        .filter((c) => c.projetoId === pid)
        .flatMap((c) =>
          c.geojson.features.map((f) => ({
            ...f,
            properties: { ...f.properties, camada: c.tipo, ut: c.ut },
          })),
        ),
      ...avaliarCenso(s, pid).map((a) => ({
        type: "Feature",
        properties: { ...a },
        geometry: { type: "Point", coordinates: [a.longitude, a.latitude] },
      })),
    ],
  };
}

export const CABECALHO_INVENTARIO = [
  "UT",
  "Faixa/Picada",
  "Árvore",
  "Plaqueta",
  "Código espécie",
  "Nome popular",
  "Nome científico",
  "CAP (cm)",
  "DAP (cm)",
  "Altura medição DAP (m)",
  "Altura comercial (m)",
  "Qualidade do fuste",
  "Observações",
  "Classificação florestal",
  "Alertas",
  "Área basal (m²)",
  "Volume (m³)",
  "Latitude (DD)",
  "Longitude (DD)",
  "Latitude (GMS)",
  "Longitude (GMS)",
  "UTM E (m)",
  "UTM N (m)",
  "Zona UTM",
];
const rotulosObs = (a: Pick<Censo, "cipos" | "ocoAparente" | "observacoes">) =>
  observacoesDe(a)
    .map((o) => ROTULO_OBSERVACAO[o])
    .join("; ");
/** Full inventory sheet: observations and forest classification in separate columns, DD + DMS + UTM. */
export function linhasInventario(s: Estado, p: Projeto): (string | number)[][] {
  const r = (v: number, casas: number) => Number(v.toFixed(casas));
  return [
    CABECALHO_INVENTARIO,
    ...avaliarCenso(s, p.id).map((a) => {
      const e = s.especies.find((e) => e.projetoId === p.id && e.codigo === a.especieId)!;
      let utm: { x: number; y: number } | undefined;
      try {
        utm = paraUTM(a, p.zona, p.hemisferio);
      } catch {
        utm = undefined;
      }
      return [
        s.uts.find((u) => u.id === a.ut)?.nome ?? a.ut,
        a.faixaPicada,
        a.numeroArvore,
        a.plaqueta ?? "",
        e.codigo,
        e.nomePopular,
        e.nomeCientifico,
        r(a.dapCm * Math.PI, 2),
        r(a.dapCm, 2),
        a.alturaMedicaoM ?? "",
        a.alturaComercialM,
        a.qualidadeFuste,
        rotulosObs(a),
        ROTULO_CLASSIFICACAO[a.destinacao],
        a.alertas.join("; "),
        r(a.areaBasal, 4),
        r(a.volume, 4),
        r(a.latitude, 7),
        r(a.longitude, 7),
        formatarDMS(a.latitude, "lat"),
        formatarDMS(a.longitude, "lon"),
        utm ? r(utm.x, 2) : "",
        utm ? r(utm.y, 2) : "",
        utm ? `${p.zona}${p.hemisferio}` : "",
      ];
    }),
  ];
}
/** UTF-8 CSV with BOM so Excel opens accents correctly; formula injection is neutralized. */
export function csvInventario(s: Estado, p: Projeto) {
  return "\uFEFF" + csvSeguro(linhasInventario(s, p));
}
const xml = (v: unknown) =>
  String(v ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const coords = (ps: Position[]) => ps.map((c) => `${c[0]},${c[1]},0`).join(" ");
function geometriaKml(g: Geometry): string {
  const poligono = (aneis: Position[][]) =>
    `<Polygon>${aneis
      .map(
        (anel, i) =>
          `<${i ? "inner" : "outer"}BoundaryIs><LinearRing><coordinates>${coords(anel)}</coordinates></LinearRing></${i ? "inner" : "outer"}BoundaryIs>`,
      )
      .join("")}</Polygon>`;
  switch (g.type) {
    case "Point":
      return `<Point><coordinates>${coords([g.coordinates])}</coordinates></Point>`;
    case "LineString":
      return `<LineString><coordinates>${coords(g.coordinates)}</coordinates></LineString>`;
    case "MultiLineString":
      return `<MultiGeometry>${g.coordinates.map((l) => `<LineString><coordinates>${coords(l)}</coordinates></LineString>`).join("")}</MultiGeometry>`;
    case "Polygon":
      return poligono(g.coordinates);
    case "MultiPolygon":
      return `<MultiGeometry>${g.coordinates.map(poligono).join("")}</MultiGeometry>`;
    default:
      throw new Error("Geometria não suportada no KML.");
  }
}
// KML colours are aabbggrr.
const COR_CLASSE: Record<Censo["destinacao"], string> = {
  CORTE: "ff0000ff",
  PORTA_SEMENTE: "ff00a5ff",
  REMANESCENTE: "ff00aa00",
  PROIBIDA_APP: "ffaa0000",
};
/** KML 2.2 of the project: one folder per layer plus the trees, styled by forest classification. */
export function kmlProjeto(s: Estado, pid: string): string {
  const p = s.projetos.find((p) => p.id === pid);
  if (!p) throw new Error("Projeto ausente.");
  const dado = (nome: string, valor: unknown) =>
    `<Data name="${xml(nome)}"><value>${xml(valor)}</value></Data>`;
  const estilos = Object.entries(COR_CLASSE)
    .map(
      ([id, cor]) =>
        `<Style id="${id}"><IconStyle><color>${cor}</color><scale>0.8</scale></IconStyle><LabelStyle><scale>0.7</scale></LabelStyle></Style>`,
    )
    .join("");
  const camadas = s.camadas
    .filter((c) => c.projetoId === pid)
    .map((c) => {
      const nomeUt = s.uts.find((u) => u.id === c.ut)?.nome;
      return `<Folder><name>${xml(c.tipo + (nomeUt ? ` — ${nomeUt}` : ""))}</name>${c.geojson.features
        .map(
          (f, i) =>
            `<Placemark><name>${xml(f.properties?.["name"] ?? f.properties?.["nome"] ?? `${c.tipo} ${i + 1}`)}</name>${geometriaKml(f.geometry)}</Placemark>`,
        )
        .join("")}</Folder>`;
    })
    .join("");
  const arvores = avaliarCenso(s, pid)
    .map((a) => {
      const e = s.especies.find((e) => e.projetoId === pid && e.codigo === a.especieId)!;
      return `<Placemark><name>${xml(a.numeroArvore)}</name><styleUrl>#${a.destinacao}</styleUrl><ExtendedData>${[
        dado("UT", s.uts.find((u) => u.id === a.ut)?.nome ?? a.ut),
        dado("Faixa/Picada", a.faixaPicada),
        dado("Plaqueta", a.plaqueta ?? ""),
        dado("Código espécie", e.codigo),
        dado("Nome popular", e.nomePopular),
        dado("Nome científico", e.nomeCientifico),
        dado("DAP (cm)", a.dapCm.toFixed(2)),
        dado("Altura comercial (m)", a.alturaComercialM),
        dado("Qualidade do fuste", a.qualidadeFuste),
        dado("Observações", rotulosObs(a)),
        dado("Classificação florestal", ROTULO_CLASSIFICACAO[a.destinacao]),
        dado("Alertas", a.alertas.join("; ")),
        dado("Volume (m³)", a.volume.toFixed(4)),
        dado("Latitude (GMS)", formatarDMS(a.latitude, "lat")),
        dado("Longitude (GMS)", formatarDMS(a.longitude, "lon")),
      ].join(
        "",
      )}</ExtendedData><Point><coordinates>${a.longitude},${a.latitude},0</coordinates></Point></Placemark>`;
    })
    .join("");
  return `<?xml version="1.0" encoding="UTF-8"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>${xml(p.nome)}</name>${estilos}${camadas}<Folder><name>Árvores</name>${arvores}</Folder></Document></kml>`;
}
/** KMZ = zipped KML with the conventional doc.kml entry. */
export async function kmzProjeto(s: Estado, pid: string): Promise<Uint8Array<ArrayBuffer>> {
  const { zipSync, strToU8 } = await import("fflate");
  const zip = zipSync({ "doc.kml": strToU8(kmlProjeto(s, pid)) }, { level: 6 });
  return new Uint8Array(zip) as Uint8Array<ArrayBuffer>;
}
