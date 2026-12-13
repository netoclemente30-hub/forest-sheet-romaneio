import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";

// Run after npm run build:android. Requires Playwright and a Chromium browser.
const playwright = process.env.PLAYWRIGHT_MODULE;
const { chromium } = await import(playwright ? pathToFileURL(playwright).href : "playwright");
const root = resolve("dist");
const id = "454af865-7c79-4437-ad32-2f05589b2493";
const prefix = "[TESTE-SIMULACAO]";
const empresa = prefix + " Emitente Fictício";
const autex = prefix + " AUTEX";
const ficha = {
  tipo: "carga", numero: prefix + " Carga", data: "2026-11-26",
  empresa: { razao_social: empresa, cnpj: null },
  pacotes: [{
    numero: prefix + " Pacote", autex, pmfs: prefix + " PMFS", poa: prefix + " POA",
    crv_percentual: 42, data: "2026-11-26",
    itens: [{ especie: prefix + " Espécie", nome_cientifico: null, tipo_peca: "Viga",
      grossura: 5, largura: 15, distribuicao_pecas: { "2.0": 4 }, total_pecas: 4, volume_m3: 0.06 }],
    toras: [{ plaqueta: 12345, arvore: 1234, secao: "A", autex, especie: prefix + " Espécie",
      nome_cientifico: null, latitude: null, longitude: null, talhao: null,
      abatida_em: "2026-11-23T22:00:00Z", arrastada_em: "2026-11-25T02:00:00Z", patio_em: "2026-11-25T13:00:00Z" }],
  }],
};

const contentTypes = { js: "text/javascript", css: "text/css", png: "image/png", html: "text/html" };
const server = createServer(async (req, res) => {
  const path = new URL(req.url, "http://localhost").pathname;
  const file = path === "/" || path.startsWith("/t/serrada/") ? resolve(root, "index.html") : resolve(root, "." + path);
  if (!file.startsWith(root + sep)) { res.writeHead(404).end(); return; }
  try {
    const body = await readFile(file);
    res.writeHead(200, { "Content-Type": contentTypes[file.split(".").at(-1)] ?? "application/octet-stream" }).end(body);
  } catch { res.writeHead(404).end(); }
});
await new Promise((done, fail) => {
  server.once("error", fail);
  server.listen(0, "127.0.0.1", done);
});
let browser;
try {
  browser = await chromium.launch({ headless: true, channel: process.env.PLAYWRIGHT_CHANNEL || "msedge" });
  const context = await browser.newContext({ serviceWorkers: "block" });
  const origin = "http://127.0.0.1:" + server.address().port;
  let chamadas = 0;
  await context.route("**/*", async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin === origin) return route.continue();
    if (url.pathname !== "/rest/v1/rpc/rastreabilidade_serrada_publica") return route.abort();
    assert.equal(request.method(), "POST");
    assert.equal(request.headers().authorization, undefined);
    assert.equal(request.headers().cookie, undefined);
    assert.equal(request.postDataJSON()._id, id);
    chamadas++;
    await route.fulfill({ json: ficha, headers: { "Access-Control-Allow-Origin": "*" } });
  });
  const page = await context.newPage();
  const response = await page.goto(origin + "/t/serrada/" + id);
  assert.equal(response.status(), 200);
  await page.getByRole("heading", { name: "Rastreabilidade da madeira", exact: true }).waitFor();
  await page.getByText(empresa, { exact: false }).waitFor();
  for (const dado of [autex, "CRV 42%", "Plaqueta 12345", "Abate 23/11/2026", "Arraste 24/11/2026", "Desdobro 26/11/2026", "4 peças"]) {
    assert.ok(await page.getByText(dado, { exact: false }).first().isVisible(), dado);
  }
  assert.ok(chamadas >= 1);
  console.log("PASS — Chromium headless, HTTP 200 local, ficha anônima e arraste no fuso de Rondônia. Supabase interceptado; zero gravações.");
  const production = process.env.E2E_PRODUCTION_ORIGIN;
  if (production) {
    const anonymous = await browser.newContext({ serviceWorkers: "block" });
    const fiscal = await anonymous.newPage();
    const publicUrl = new URL("/t/serrada/" + id, production);
    const navigation = await fiscal.goto(publicUrl.href, { waitUntil: "domcontentloaded" });
    assert.equal(navigation.status(), 200);
    await fiscal.getByRole("heading", { name: "Rastreabilidade da madeira", exact: true }).waitFor();
    await fiscal.getByText("Ficha pública não encontrada.", { exact: true }).waitFor();
    console.log("PASS — produção: HTTP 200, sem login, e código inexistente tratado pela ficha.");
  }
} finally {
  try { await browser?.close(); } finally { server.close(); }
}
