import { describe, expect, it } from "vitest";
import { fichasClientes, gerarRelatorioCliente } from "./clientes-financeiro";
import type { Receita, Recebimento } from "./financeiro-receitas";

const venda: Receita = {
  id: "v1",
  empresa_id: "A",
  cliente_nome: "Madeira Azul",
  cliente_documento: "12.345/0001-90",
  carga: "Carga 01",
  data: "2026-12-01",
  valor_centavos: 100000,
};
const pagamento: Recebimento = {
  id: "p1",
  empresa_id: "A",
  receita_id: "v1",
  data: "2026-12-02",
  valor_centavos: 25000,
  historico: "entrada",
};
describe("ficha financeira de clientes", () => {
  it("reúne vendas e parcelas por documento sem misturar empresas ou homônimos", () => {
    const fichas = fichasClientes(
      "A",
      [{ nome: "Madeira Azul", documento: "12345000190" }],
      [
        venda,
        { ...venda, id: "v2", empresa_id: "B", valor_centavos: 900000 },
        { ...venda, id: "v3", cliente_documento: "", valor_centavos: 10000 },
      ],
      [pagamento, { ...pagamento, id: "p2", empresa_id: "B", valor_centavos: 900000 }],
    );
    expect(fichas).toHaveLength(2);
    const f = fichas.find((x) => x.documento);
    expect(f).toMatchObject({ comprado: 100000, recebido: 25000, saldo: 75000 });
    expect(f?.vendas.map((v) => v.id)).toEqual(["v1"]);
    expect(f?.recebimentos.map((p) => p.id)).toEqual(["p1"]);
    expect(fichas.find((x) => !x.documento)?.saldo).toBe(10000);
  });
  it("gera PDF e planilha com histórico do cliente", async () => {
    const ficha = fichasClientes("A", [], [venda], [pagamento])[0]!;
    const pdf = await gerarRelatorioCliente(ficha, "pdf");
    expect(pdf.nome).toMatch(/\.pdf$/);
    expect(pdf.blob.size).toBeGreaterThan(100);
    const planilha = await gerarRelatorioCliente(ficha, "excel");
    const bytes = await new Promise<ArrayBuffer>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as ArrayBuffer);
      reader.onerror = () => reject(reader.error);
      reader.readAsArrayBuffer(planilha.blob);
    });
    const XLSX = await import("xlsx");
    const wb = XLSX.read(bytes, { type: "array" });
    expect(wb.SheetNames).toEqual(["Resumo", "Vendas", "Recebimentos"]);
    expect(XLSX.utils.sheet_to_json(wb.Sheets["Vendas"]!, { header: 1 })[1]).toEqual([
      "2026-12-01",
      "Carga 01",
      1000,
      250,
      750,
    ]);
  });
});
