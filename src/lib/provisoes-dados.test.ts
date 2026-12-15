import { describe, expect, it, vi } from "vitest";
import {
  carregarProvisoes,
  colaboradoresProvisao,
  type RegistroColaborador,
} from "./provisoes-dados";
const mocks = vi.hoisted(() => ({ paginas: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: (t: string) => {
      const chain = {
        select: () => chain,
        eq: () => chain,
        order: () => chain,
        range: (a: number, b: number) => mocks.paginas(t, a, b),
      };
      return chain;
    },
  },
}));
const linha = (d: Partial<RegistroColaborador>): RegistroColaborador => ({
  id: "r",
  empresa_id: "e",
  titulo: "Teste",
  subaba: "funcionarios",
  criado_em: "2026-01-01",
  detalhes: {
    tipo_registro: "cadastro",
    colaborador_id: "c",
    salario_base: 3000,
    data_admissao: "2025-01-01",
    vinculo: "clt",
  },
  ...d,
});
describe("dados de provisões", () => {
  it("isola empresa, deduplica colaborador e prefere cadastro à folha", () => {
    const lista = colaboradoresProvisao(
      [
        linha({}),
        linha({
          id: "folha",
          criado_em: "2026-12-01",
          detalhes: { colaborador_id: "c", salario_base: 4000, tipo_registro: "folha" },
        }),
        linha({ empresa_id: "outra", id: "outra" }),
      ],
      "e",
    );
    expect(lista).toHaveLength(1);
    expect(lista[0]?.salario).toBe(3000);
  });
  it("não infere CLT de cadastro sem vínculo", () => {
    expect(
      colaboradoresProvisao([linha({ detalhes: { colaborador_id: "c" } })], "e")[0]?.vinculo,
    ).toBe("nao_informado");
  });
  it("continua paginação mesmo quando página é menor que 500", async () => {
    mocks.paginas.mockImplementation(async (t, a) => ({
      data: t === "provisoes_pagamentos" && a < 2 ? [{ id: String(a) }] : [],
      error: null,
    }));
    const d = await carregarProvisoes("e");
    expect(d.pagamentos).toHaveLength(2);
    expect(mocks.paginas).toHaveBeenCalledWith("provisoes_pagamentos", 2, 501);
  });
});
