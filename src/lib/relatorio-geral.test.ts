import { describe, expect, it } from "vitest";
import { gerarRelatorioFinanceiro, linhasRelatorioFinanceiro } from "./financeiro-exportacao";
import { totaisVazios } from "./financeiro-receitas";
import type { LancamentoGeral } from "./relatorio-geral-dados";

describe("Relatório financeiro geral", () => {
  it("gera PDF e planilha com as seções financeiras gerais", async () => {
    const dados = {
      empresa: "A",
      mes: "2026-12",
      receitas: [],
      recebimentos: [],
      encargos: [],
      totais: totaisVazios,
      lancamentos: [],
      folha: [],
      provisoes: [],
    };
    const pdf = await gerarRelatorioFinanceiro(dados, "pdf");
    expect(pdf.nome).toMatch(/\.pdf$/);
    expect(pdf.blob.size).toBeGreaterThan(100);
    const excel = await gerarRelatorioFinanceiro(dados, "excel");
    const bytes = await new Promise<ArrayBuffer>((resolve, reject) => {
      const leitor = new FileReader();
      leitor.onload = () => resolve(leitor.result as ArrayBuffer);
      leitor.onerror = () => reject(leitor.error);
      leitor.readAsArrayBuffer(excel.blob);
    });
    const XLSX = await import("xlsx");
    const workbook = XLSX.read(bytes, { type: "array" });
    expect(workbook.SheetNames).toEqual([
      "Resumo",
      "Vendas e carteira",
      "Recebimentos",
      "Impostos e encargos",
      "Lançamentos",
      "Pagamentos folha",
      "13 férias e acertos",
    ]);
  });
  it("reúne as áreas, pagamentos e histórico sem misturar empresas ou somar cadastros", () => {
    const base = {
      empresa_id: "A",
      categoria: "Geral",
      descricao: "",
      valor: 100,
      data: "2026-12-10",
      status: "pago",
    };
    const lancamentos: LancamentoGeral[] = [
      ...["funcionarios", "manejos", "insumos", "despesas", "exploracao"].map((subaba) => ({
        ...base,
        id: subaba,
        subaba,
        titulo: subaba,
      })),
      {
        ...base,
        id: "cad",
        subaba: "funcionarios",
        titulo: "Ana",
        detalhes: { tipo_registro: "cadastro", colaborador_id: "col-1" },
      },
      { ...base, id: "outra", empresa_id: "B", subaba: "despesas", titulo: "Outra empresa" },
      { ...base, id: "fora", data: "2026-11-01", subaba: "despesas", titulo: "Outro mês" },
    ];
    const resultado = linhasRelatorioFinanceiro({
      empresa: "A",
      mes: "2026-12",
      receitas: [],
      recebimentos: [],
      encargos: [],
      totais: totaisVazios,
      lancamentos,
      folha: [
        {
          empresa_id: "A",
          colaborador_id: "col-1",
          fechamento_id: "f",
          data_pagamento: "2026-12-15",
          competencia: "2026-11-01",
          tipo: "parcial",
          valor: 75,
          forma: "Pix",
        },
        {
          empresa_id: "B",
          colaborador_id: "col-1",
          fechamento_id: "x",
          data_pagamento: "2026-12-15",
          competencia: "2026-11-01",
          tipo: "parcial",
          valor: 999,
          forma: "Pix",
        },
      ],
      provisoes: [
        {
          empresa_id: "A",
          colaborador_id: "col-1",
          pago_em: "2026-12-18",
          tipo: "ferias",
          referencia_ano_ou_periodo: "2026",
          valor_liquido: 120,
          eh_historico: false,
        },
        {
          empresa_id: "A",
          colaborador_id: "col-1",
          pago_em: "2026-12-19",
          tipo: "decimo_1",
          referencia_ano_ou_periodo: "2026",
          valor_liquido: 40,
          eh_historico: true,
        },
      ],
    });
    expect(resultado.lancamentos).toHaveLength(5);
    expect(resultado.folha).toEqual([["2026-12-15", "Ana", "2026-11-01", "parcial", 75, "Pix"]]);
    expect(resultado.provisoes.map((p) => p[5])).toEqual([
      "Pagamento registrado",
      "Histórico anterior",
    ]);
    expect(resultado.resumo).toContainEqual(["13º, férias e acertos — pagos no período", 120]);
    expect(resultado.resumo).toContainEqual(["13º, férias e acertos — histórico anterior", 40]);
    expect(resultado.resumo).toContainEqual(["Manejo lançado — marcado pago", 100]);
  });
});
