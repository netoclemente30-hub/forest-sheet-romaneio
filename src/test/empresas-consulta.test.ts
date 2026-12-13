import { describe, expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import {
  chaveEmpresasMenu,
  ehConsultaDeEmpresas,
  invalidarEmpresas,
  listarEmpresasMenu,
  manterNaTrocaDeEmpresa,
} from "@/lib/empresas-consulta";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

// Regra: criar ou liberar uma empresa tem que atualizar tanto a tabela da tela
// Usuários quanto o seletor do topo, sem recarregar o app.
describe("lista de empresas: tela Usuários e seletor do topo", () => {
  it("usa o cliente autenticado, respeita as linhas retornadas pela consulta RLS e propaga erros para retry", async () => {
    const dados = [{ id: "e1", nome: "Empresa autenticada", status: "ativa" }];
    const order = vi.fn().mockResolvedValue({ data: dados, error: null });
    const select = vi.fn().mockReturnValue({ order });
    const from = vi.fn().mockReturnValue({ select });
    const client = { from } as unknown as SupabaseClient<Database>;

    await expect(listarEmpresasMenu(client)).resolves.toEqual(dados);
    expect(from).toHaveBeenCalledWith("empresas");
    expect(select).toHaveBeenCalledWith("id, nome, status");
    expect(order).toHaveBeenCalledWith("nome");

    const falha = new Error("Falha temporária de rede");
    order.mockResolvedValueOnce({ data: null, error: falha });
    await expect(listarEmpresasMenu(client)).rejects.toBe(falha);
  });

  it("reconhece as duas consultas da lista de empresas", () => {
    expect(ehConsultaDeEmpresas(["empresas"])).toBe(true);
    expect(ehConsultaDeEmpresas(chaveEmpresasMenu("u1"))).toBe(true);
    expect(ehConsultaDeEmpresas(["usuarios"])).toBe(false);
    expect(ehConsultaDeEmpresas(["toras"])).toBe(false);
  });

  it("atualiza as duas listas ao criar ou liberar uma empresa", async () => {
    const qc = new QueryClient();
    qc.setQueryData(["empresas"], [{ id: "e1", nome: "RJ", status: "pendente" }]);
    qc.setQueryData(chaveEmpresasMenu("u1"), [{ id: "e1", nome: "RJ", status: "pendente" }]);
    qc.setQueryData(["toras"], [{ plaqueta: 1 }]);

    await invalidarEmpresas(qc);

    expect(qc.getQueryState(["empresas"])?.isInvalidated).toBe(true);
    expect(qc.getQueryState(chaveEmpresasMenu("u1"))?.isInvalidated).toBe(true);
    expect(qc.getQueryState(["toras"])?.isInvalidated).toBe(false);
  });

  it("mantém as listas de empresas na troca de empresa e descarta o resto", () => {
    expect(manterNaTrocaDeEmpresa(["empresas"])).toBe(true);
    expect(manterNaTrocaDeEmpresa(chaveEmpresasMenu("u1"))).toBe(true);
    expect(manterNaTrocaDeEmpresa(["toras"])).toBe(false);
    expect(manterNaTrocaDeEmpresa(["registros"])).toBe(false);
  });
});
