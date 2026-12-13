import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { QueryClient } from "@tanstack/react-query";
import {
  chaveEmpresasMenu,
  ehConsultaDeEmpresas,
  invalidarEmpresas,
  manterNaTrocaDeEmpresa,
  listarEmpresasMenu,
} from "@/lib/empresas-consulta";

// Regra: criar ou liberar uma empresa tem que atualizar tanto a tabela da tela
// Usuários quanto o seletor do topo, sem recarregar o app.
describe("lista de empresas: tela Usuários e seletor do topo", () => {
  function clienteComResposta(data: unknown, error: unknown = null) {
    const order = vi.fn().mockResolvedValue({ data, error });
    const select = vi.fn().mockReturnValue({ order });
    const from = vi.fn().mockReturnValue({ select });
    return { client: { from } as unknown as SupabaseClient<Database>, from, select, order };
  }

  it("carrega todas as empresas permitidas pela sessão sem serviço administrativo", async () => {
    const permitidas = [{ id: "e1", nome: "Empresa A", status: "ativa" }, { id: "e2", nome: "Empresa B", status: "ativa" }];
    const mock = clienteComResposta(permitidas);
    expect(await listarEmpresasMenu(mock.client)).toEqual(permitidas);
    expect(mock.from).toHaveBeenCalledWith("empresas");
    expect(mock.select).toHaveBeenCalledWith("id, nome, status");
    expect(mock.order).toHaveBeenCalledWith("nome");
  });

  it("não acrescenta empresas que a consulta protegida não retornou", async () => {
    const permitidas = [{ id: "e1", nome: "Minha empresa", status: "ativa" }];
    expect(await listarEmpresasMenu(clienteComResposta(permitidas).client)).toEqual(permitidas);
    expect(await listarEmpresasMenu(clienteComResposta(null).client)).toEqual([]);
  });

  it("propaga falha de permissão para permitir erro visível e nova tentativa", async () => {
    const error = new Error("permission denied");
    await expect(listarEmpresasMenu(clienteComResposta(null, error).client)).rejects.toBe(error);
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
