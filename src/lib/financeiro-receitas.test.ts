import { describe, expect, it } from "vitest";
import {
  conferirRecebimento,
  lerCentavos,
  resumoReceita,
  totaisDoPeriodo,
  vendaSchema,
  type Receita,
  type Recebimento,
  type Encargo,
} from "./financeiro-receitas";
import { linhasRelatorioFinanceiro } from "./financeiro-exportacao";

const venda: Receita = {
  id: "v1",
  empresa_id: "A",
  cliente_nome: "Cliente",
  cliente_documento: "",
  carga: "Carga 1",
  data: "2026-11-01",
  valor_centavos: 100000,
};
const pagamentos: Recebimento[] = [
  {
    id: "p1",
    empresa_id: "A",
    receita_id: "v1",
    data: "2026-11-05",
    valor_centavos: 30000,
    historico: "entrada",
  },
  {
    id: "p2",
    empresa_id: "A",
    receita_id: "v1",
    data: "2026-12-05",
    valor_centavos: 20000,
    historico: "parcela",
  },
  {
    id: "p3",
    empresa_id: "B",
    receita_id: "v1",
    data: "2026-12-06",
    valor_centavos: 50000,
    historico: "outra empresa",
  },
];
const encargo: Encargo = {
  id: "e1",
  empresa_id: "A",
  competencia: "2026-11-01",
  tipo: "FGTS",
  descricao: "Guia",
  valor_centavos: 10000,
  vencimento: "2026-12-20",
  pago_em: "2026-12-15",
};

describe("Receitas e encargos", () => {
  it("aceita venda sem recebimento inicial e rejeita recebimento acima do valor", () => {
    const dados = {
      cliente_nome: "Cliente",
      cliente_documento: "",
      carga: "1",
      data: "2026-12-01",
      valor_centavos: 10000,
      inicial_centavos: 0,
    };
    expect(vendaSchema.safeParse(dados).success).toBe(true);
    expect(vendaSchema.safeParse({ ...dados, inicial_centavos: 10001 }).success).toBe(false);
    expect(lerCentavos("12,09")).toBe(1209);
    expect(() => lerCentavos("-5")).toThrow();
  });
  it("calcula pagamentos parciais por empresa e bloqueia valores acima do saldo", () => {
    expect(resumoReceita(venda, pagamentos)).toEqual({
      recebido: 50000,
      saldo: 50000,
      status: "parcial",
    });
    expect(conferirRecebimento(venda, pagamentos, 50000)).toBe(0);
    expect(() => conferirRecebimento(venda, pagamentos, 50001)).toThrow();
    expect(resumoReceita(venda, pagamentos, "2026-11-30").saldo).toBe(70000);
  });
  it("separa recebimentos de vendas anteriores e encargos pagos no mês", () => {
    const t = totaisDoPeriodo("A", "2026-12", [venda], pagamentos, [encargo]);
    expect(t).toEqual({
      vendido: 0,
      recebido: 20000,
      a_receber: 50000,
      encargos_previstos: 0,
      encargos_pagos: 10000,
      encargos_pendentes: 0,
    });
    const l = linhasRelatorioFinanceiro({
      empresa: "A",
      mes: "2026-12",
      receitas: [venda],
      recebimentos: pagamentos,
      encargos: [encargo],
      totais: t,
    });
    expect(l.recebimentos).toHaveLength(1);
    expect(l.recebimentos[0]).toEqual(["2026-12-05", "Cliente", "Carga 1", 200, "parcela"]);
    expect(l.vendas[0]?.[6]).toBe(500);
  });
});
