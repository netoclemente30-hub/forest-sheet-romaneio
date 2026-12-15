import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  chamadas: [] as { tabela: string; tipo: string; campo: string; valor: unknown }[],
  falhar: "",
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: (tabela: string) => {
      const q = {
        select: () => q,
        eq: (campo: string, valor: unknown) => {
          mocks.chamadas.push({ tabela, tipo: "eq", campo, valor });
          return q;
        },
        gte: (campo: string, valor: unknown) => {
          mocks.chamadas.push({ tabela, tipo: "gte", campo, valor });
          return q;
        },
        lte: (campo: string, valor: unknown) => {
          mocks.chamadas.push({ tabela, tipo: "lte", campo, valor });
          return q;
        },
        order: () => q,
        range: async () => ({
          data: [],
          error: mocks.falhar === tabela ? { message: "acesso negado" } : null,
        }),
      };
      return q;
    },
  },
}));
import { carregarPagamentosRelatorio } from "./relatorio-geral-dados";

beforeEach(() => {
  mocks.chamadas.length = 0;
  mocks.falhar = "";
});
it("consulta cada fonte pela empresa e pagamentos pelo mês solicitado", async () => {
  await carregarPagamentosRelatorio("empresa-A", "2026-12");
  expect(mocks.chamadas.filter((x) => x.tipo === "eq")).toEqual([
    { tabela: "financeiro_lancamentos", tipo: "eq", campo: "empresa_id", valor: "empresa-A" },
    { tabela: "folha_pagamentos", tipo: "eq", campo: "empresa_id", valor: "empresa-A" },
    { tabela: "provisoes_pagamentos", tipo: "eq", campo: "empresa_id", valor: "empresa-A" },
  ]);
  expect(mocks.chamadas).toContainEqual({
    tabela: "folha_pagamentos",
    tipo: "gte",
    campo: "data_pagamento",
    valor: "2026-12-01",
  });
  expect(mocks.chamadas).toContainEqual({
    tabela: "provisoes_pagamentos",
    tipo: "lte",
    campo: "pago_em",
    valor: "2026-12-31",
  });
});
it("interrompe exportação se faltar permissão em uma fonte", async () => {
  mocks.falhar = "provisoes_pagamentos";
  await expect(carregarPagamentosRelatorio("empresa-A", "2026-12")).rejects.toThrow(
    /acesso negado/,
  );
});
