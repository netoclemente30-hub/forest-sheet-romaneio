import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

// These are static regression checks, not proof of the live database policies.
const sql = readFileSync(
  resolve(process.cwd(), "drizzle/migrations/0061_receitas_encargos_financeiros.sql"),
  "utf8",
);
const tabelas = [
  "financeiro_receitas",
  "financeiro_recebimentos",
  "financeiro_encargos",
  "financeiro_operacoes",
];

describe("Regras financeiras registradas na migration", () => {
  it.each(tabelas)("habilita RLS e restringe leitura de %s à empresa autorizada", (tabela) => {
    expect(sql).toContain(`ALTER TABLE public.${tabela} ENABLE ROW LEVEL SECURITY`);
    expect(sql).toMatch(
      new RegExp(
        `ON public\\.${tabela} FOR SELECT TO authenticated USING\\(public\\.pode_fiscal\\(empresa_id\\)\\)`,
      ),
    );
  });
  it("autoriza a RPC antes das gravações, trava venda e vincula recebimento à empresa", () => {
    expect(sql).toContain(
      "FOREIGN KEY(empresa_id,receita_id) REFERENCES public.financeiro_receitas(empresa_id,id)",
    );
    expect(sql).toContain("NOT coalesce(public.pode_fiscal(_empresa),false)");
    expect(sql).toContain(
      "WHERE empresa_id=_empresa AND id=(_dados->>'receita_id')::uuid FOR UPDATE",
    );
    expect(sql).toContain(
      "WHERE empresa_id=_empresa AND id=(_dados->>'encargo_id')::uuid FOR UPDATE",
    );
    expect(sql).toContain("PRIMARY KEY(empresa_id,operacao_id)");
    expect(sql).toContain("SECURITY INVOKER");
    for (const tabela of tabelas) {
      expect(sql).not.toMatch(
        new RegExp(`ON public\\.${tabela} FOR (?:INSERT|UPDATE|DELETE) TO authenticated`, "i"),
      );
    }
  });
});
