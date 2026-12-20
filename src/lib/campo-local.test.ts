import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import {
  guardarFotoLocal,
  guardarPresencaLocal,
  guardarPresencaComHistorico,
  listarHistoricoPresencaLocal,
  mesclarPresencasRemotas,
  confirmarPresencaEnviada,
  listarFotosRastro,
  listarPresencasEmpresa,
  listarPresencasPendentesEmpresa,
  listarPresencasLocais,
} from "./campo-local";

beforeEach(() => indexedDB.deleteDatabase("gestor-florestal-campo-v1"));

describe("persistência local de campo", () => {
  it("isola presenças por empresa e funcionário", async () => {
    await guardarPresencaLocal({
      id: "a",
      empresaId: "e1",
      funcionarioId: "u1",
      funcionarioNome: "Ana",
      data: "2026-12-12",
      turno: "08h",
      status: "presente",
      justificativa: null,
      criadoEm: "2026-12-12T08:00:00Z",
      sincronizadaEm: null,
    });
    await guardarPresencaLocal({
      id: "b",
      empresaId: "e2",
      funcionarioId: "u1",
      funcionarioNome: "Ana",
      data: "2026-12-12",
      turno: "08h",
      status: "presente",
      justificativa: null,
      criadoEm: "2026-12-12T08:00:00Z",
      sincronizadaEm: null,
    });
    expect(await listarPresencasLocais("e1", "u1")).toHaveLength(1);
    expect(await listarPresencasLocais("e2", "u2")).toEqual([]);
  });
  it("registra criação e correção no histórico local sem misturar empresas", async () => {
    const inicial = {
      id: "h1",
      empresaId: "e1",
      funcionarioId: "u1",
      funcionarioNome: "Ana",
      colaboradorId: "c1",
      data: "2026-12-12",
      turno: "08h" as const,
      status: "presente" as const,
      justificativa: null,
      criadoEm: "2026-12-12T08:00:00Z",
      sincronizadaEm: null,
    };
    const corrigido = { ...inicial, funcionarioId: "u2", status: "meio_dia" as const };
    await guardarPresencaComHistorico(inicial);
    await guardarPresencaComHistorico(corrigido);
    const historico = await listarHistoricoPresencaLocal("e1", "h1");
    expect(historico).toHaveLength(2);
    expect(historico.find((h) => h.usuarioId === "u1")?.anterior).toBeNull();
    expect(historico.find((h) => h.usuarioId === "u2")).toMatchObject({
      anterior: inicial,
      novo: corrigido,
    });
    expect(await listarHistoricoPresencaLocal("e2", "h1")).toEqual([]);
    await expect(guardarPresencaComHistorico({ ...corrigido, empresaId: "e2" })).rejects.toThrow();
    expect(await listarHistoricoPresencaLocal("e1", "h1")).toHaveLength(2);
  });
  it("preserva a identificação do colaborador em operação offline", async () => {
    const registro = {
      id: "vinculada",
      empresaId: "e1",
      funcionarioId: "u1",
      funcionarioNome: "Ana",
      colaboradorId: "dcf6d03f-36d3-4fe8-9803-1b7e11182484",
      data: "2026-12-12",
      turno: "08h" as const,
      status: "presente" as const,
      justificativa: null,
      criadoEm: "2026-12-12T08:00:00Z",
      sincronizadaEm: null,
    };
    await guardarPresencaLocal(registro);
    await mesclarPresencasRemotas("e1", "u1", [
      { ...registro, colaboradorId: null, sincronizadaEm: "2026-12-12T09:00:00Z" },
    ]);
    expect(await listarPresencasLocais("e1", "u1")).toEqual([registro]);
  });
  it("preserva presença pendente ao baixar dados antigos e ignora outra empresa", async () => {
    const pendente = {
      id: "pres-1",
      empresaId: "empresa-a",
      funcionarioId: "usuario-a",
      funcionarioNome: "Ana",
      data: "2026-12-12",
      turno: "08h" as const,
      status: "falta_justificada" as const,
      justificativa: "Atestado",
      criadoEm: "2026-12-12T08:00:00Z",
      sincronizadaEm: null,
    };
    await guardarPresencaLocal(pendente);
    await mesclarPresencasRemotas("empresa-a", "usuario-a", [
      {
        ...pendente,
        status: "presente",
        justificativa: null,
        sincronizadaEm: "2026-12-12T08:00:00Z",
      },
      {
        ...pendente,
        id: "empresa-b",
        empresaId: "empresa-b",
        sincronizadaEm: "2026-12-12T08:00:00Z",
      },
    ]);
    expect(await listarPresencasLocais("empresa-a", "usuario-a")).toEqual([pendente]);
    expect(await listarPresencasLocais("empresa-b", "usuario-a")).toEqual([]);
  });
  it("não confirma uma edição realizada enquanto a versão anterior era enviada", async () => {
    const original = {
      id: "pres-2",
      empresaId: "empresa-a",
      funcionarioId: "usuario-a",
      funcionarioNome: "Ana",
      data: "2026-12-12",
      turno: "08h" as const,
      status: "presente" as const,
      justificativa: null,
      criadoEm: "2026-12-12T08:00:00Z",
      sincronizadaEm: null,
    };
    const editada = { ...original, status: "meio_dia" as const };
    await guardarPresencaLocal(original);
    await guardarPresencaLocal(editada);
    await confirmarPresencaEnviada(original);
    expect(await listarPresencasLocais("empresa-a", "usuario-a")).toEqual([editada]);
    await confirmarPresencaEnviada(editada);
    expect((await listarPresencasLocais("empresa-a", "usuario-a"))[0]?.sincronizadaEm).toBeTruthy();
  });
  it("exibe registros sincronizados da empresa de outros operadores sem enviar pendências deles", async () => {
    const remoto = {
      id: "remoto",
      empresaId: "e1",
      funcionarioId: "outro",
      funcionarioNome: "João",
      data: "2026-12-12",
      turno: "08h" as const,
      status: "presente" as const,
      justificativa: null,
      criadoEm: "2026-12-12T08:00:00Z",
      sincronizadaEm: "2026-12-12T09:00:00Z",
    };
    await guardarPresencaLocal({
      ...remoto,
      id: "pendente-outro",
      funcionarioNome: "Ana",
      sincronizadaEm: null,
    });
    await mesclarPresencasRemotas("e1", "gerente", [
      remoto,
      { ...remoto, id: "outra-empresa", empresaId: "e2" },
    ]);
    expect((await listarPresencasPendentesEmpresa("e1")).map((p) => p.id)).toEqual([
      "pendente-outro",
    ]);
    expect(await listarPresencasPendentesEmpresa("e2")).toEqual([]);
    expect(await listarPresencasEmpresa("e1", "gerente")).toEqual([remoto]);
    expect(await listarPresencasLocais("e1", "gerente")).toEqual([]);
    expect(await listarPresencasEmpresa("e2", "gerente")).toEqual([]);
  });
  it("não substitui correção pendente por registro remoto de outro operador", async () => {
    const pendente = {
      id: "mesmo",
      empresaId: "e1",
      funcionarioId: "gerente",
      funcionarioNome: "Ana",
      data: "2026-12-12",
      turno: "08h" as const,
      status: "meio_dia" as const,
      justificativa: null,
      criadoEm: "2026-12-12T08:00:00Z",
      sincronizadaEm: null,
    };
    await guardarPresencaLocal(pendente);
    await mesclarPresencasRemotas("e1", "gerente", [
      {
        ...pendente,
        funcionarioId: "outro",
        status: "presente",
        sincronizadaEm: "2026-12-12T10:00:00Z",
      },
    ]);
    expect(await listarPresencasEmpresa("e1", "gerente")).toEqual([pendente]);
  });
  it("persiste fotografias originais isoladas por empresa, AUTEX e rastro", async () => {
    await guardarFotoLocal({
      id: "1",
      empresaId: "e1",
      autex: "A",
      rastroId: "r1",
      blob: new Blob(["foto"]),
      nome: "campo.jpg",
      mimeType: "image/jpeg",
      lat: -8,
      lng: -63,
      utmZona: 20,
      utmHemisferio: "S",
      utmLeste: 320000,
      utmNorte: 9000000,
      precisao: 5,
      capturadaEm: "2026-12-12T15:00:00Z",
      arvoreNumero: 44,
      especie: "Cedro",
      explanadaNome: null,
    });
    expect(await listarFotosRastro("e1", "A", "r1")).toHaveLength(1);
    expect(await listarFotosRastro("e1", "B", "r1")).toEqual([]);
    expect(await listarFotosRastro("e2", "A", "r1")).toEqual([]);
  });
});
