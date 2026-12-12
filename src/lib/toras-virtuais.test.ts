import { describe, expect, it } from "vitest";
import { backupTorasVirtuais, exportarVirtuaisSinaflor, proximaSecao, sugerirToraVirtual, volumeDisponivelParaProjecao, listarArvoresEmPeParaSimular, simularArvoreEmPe } from "./toras-virtuais";
import { volumeTora } from './volume';
import { filtrarStatusVirtuais, pendentesVirtuaisSinaflor } from './toras-virtuais';

describe('confirmação Sinaflor e exportações sucessivas', () => {
  it('exclui confirmadas, preserva pendentes ao baixar e permite reexportar após desfazer', async () => {
    const [a] = simularArvoreEmPe(emPe, 70, 'empresa');
    const [b] = simularArvoreEmPe({ ...emPe, numero: 2 }, 70, 'empresa');
    const lancada = { ...a!, lancadaEm: '2026-12-10T12:00:00Z', lancadaPor: 'usuario' };
    const ler = (blob: Blob) => new Promise<string>(resolve => { const r = new FileReader(); r.onload = () => resolve(String(r.result)); r.readAsText(blob); });
    const primeira = await ler(exportarVirtuaisSinaflor([lancada, b!], 'empresa', 'A').blob);
    expect(primeira).toBe(await ler(exportarVirtuaisSinaflor([b!], 'empresa', 'A').blob));
    expect(b!.lancadaEm).toBeUndefined();
    expect(() => exportarVirtuaisSinaflor([lancada, { ...b!, lancadaEm: lancada.lancadaEm }], 'empresa', 'A')).toThrow(/pendente/i);
    expect(pendentesVirtuaisSinaflor([{ ...lancada, lancadaEm: null }, b!])).toHaveLength(2);
    expect(filtrarStatusVirtuais([lancada, b!], 'pendentes')).toEqual([b]);
    expect(filtrarStatusVirtuais([lancada, b!], 'lancadas')).toEqual([lancada]);
    expect(filtrarStatusVirtuais([lancada, b!], 'todas')).toHaveLength(2);
  });
  it('move sugestões concluídas para o filtro próprio sem confirmar Sinaflor', () => {
    const [a] = simularArvoreEmPe(emPe, 70, 'empresa');
    if (!a) throw new Error('Simulação não gerou seção');
    const concluida = { ...a, concluidaEm: '2026-12-11T00:00:00Z', concluidaPor: 'usuario' };
    const lancada = { ...concluida, lancadaEm: '2026-12-11T01:00:00Z', lancadaPor: 'usuario' };
    expect(filtrarStatusVirtuais([concluida], 'pendentes')).toEqual([]);
    expect(filtrarStatusVirtuais([concluida], 'concluidas')).toEqual([concluida]);
    expect(filtrarStatusVirtuais([concluida], 'lancadas')).toEqual([]);
    expect(pendentesVirtuaisSinaflor([concluida])).toEqual([concluida]);
    expect(filtrarStatusVirtuais([lancada], 'concluidas')).toEqual([lancada]);
    expect(filtrarStatusVirtuais([lancada], 'lancadas')).toEqual([]);
  });
  it('inclui as 17 concluídas mesmo lançadas no Sinaflor, sem alterar datas ou autores', () => {
    const [a] = simularArvoreEmPe(emPe, 70, 'empresa');
    if (!a) throw new Error('Simulação não gerou seção');
    const toras = Array.from({ length: 17 }, (_, i) => ({ ...a, id: `tora-${i}`, arvore: i + 1,
      concluidaEm: '2026-12-11T01:01:15.656Z', concluidaPor: null,
      lancadaEm: '2026-12-10T17:25:09.523Z', lancadaPor: 'usuario' }));
    const originais = structuredClone(toras);
    const somenteLancada = { ...a, lancadaEm: '2026-12-10T17:25:09.523Z' };
    expect(filtrarStatusVirtuais([...toras, somenteLancada, a], 'concluidas')).toEqual(toras);
    expect(filtrarStatusVirtuais(toras, 'concluidas')).toHaveLength(17);
    expect(filtrarStatusVirtuais(toras, 'lancadas')).toEqual([]);
    expect(filtrarStatusVirtuais(toras, 'pendentes')).toEqual([]);
    expect(toras).toEqual(originais);
  });
  it('separa 260 lançadas com 67 concluídas em 193 lançadas, 67 concluídas e 0 pendentes', () => {
    const [a] = simularArvoreEmPe(emPe, 70, 'empresa');
    if (!a) throw new Error('Simulação não gerou seção');
    const toras = Array.from({ length: 260 }, (_, i) => ({ ...a, id: `tora-${i}`, arvore: i + 1,
      lancadaEm: '2026-12-10T17:25:09.523Z', lancadaPor: 'usuario',
      ...(i < 67 ? { concluidaEm: '2026-12-11T01:01:15.656Z', concluidaPor: 'usuario' } : {}) }));
    expect(filtrarStatusVirtuais(toras, 'lancadas')).toHaveLength(193);
    expect(filtrarStatusVirtuais(toras, 'concluidas')).toHaveLength(67);
    expect(filtrarStatusVirtuais(toras, 'pendentes')).toHaveLength(0);
    expect(filtrarStatusVirtuais(toras, 'todas')).toHaveLength(260);
  });
  it('não reexporta cópia antiga da mesma identidade já confirmada', () => {
    const [t] = simularArvoreEmPe(emPe, 70, 'empresa');
    expect(pendentesVirtuaisSinaflor([t!, { ...t!, id: 'outro', lancadaEm: '2026-12-10T12:00:00Z' }])).toEqual([]);
  });
});

const emPe = { numero: 1, autex: 'A', empresa_id: 'empresa', categoria: 'A explorar', nome_vulgar: 'Ipê', nome_cientifico: null, volume: 2, dap: 50, altura: 20, cap: 157, abatida_em: null, nao_abatida_motivo: null };
describe('assistente de árvores em pé', () => {
  it.each([5, 20, 50, 50.1234, 99.99, 150])('mantém topo < pé < DAP para DAP %s cm', dap => {
    const [t] = simularArvoreEmPe({ ...emPe, dap }, 70, 'empresa');
    expect(t!.dPe1).toBe(Math.floor(dap * 0.95 * 100) / 100);
    for (const pe of [t!.dPe1, t!.dPe2]) {
      expect(pe).toBeGreaterThan(0); expect(pe).toBeLessThan(dap);
      for (const topo of [t!.dTopo1, t!.dTopo2]) expect(topo).toBeLessThan(pe);
    }
    expect(t!.dTopo1 / t!.dPe1).toBeGreaterThanOrEqual(0.88);
    expect(t!.dTopo2 / t!.dPe2).toBeGreaterThanOrEqual(0.88);
    expect(t!.dTopo1 / t!.dPe1).toBeLessThanOrEqual(0.92);
    expect(t!.dTopo2 / t!.dPe2).toBeLessThanOrEqual(0.92);
    expect(t!.dPe1 - t!.dPe2).toBeCloseTo(Math.min(1, t!.dPe1 * 0.05), 1);
    expect(t!.volumeProjetado).toBeLessThanOrEqual(1.4001);
  });
  it('rejeita DAP minúsculo em vez de gerar diâmetros nulos', () => {
    expect(() => simularArvoreEmPe({ ...emPe, dap: 0.01 }, 70, 'empresa')).toThrow(/DAP insuficiente/);
  });
  it('mantém as medidas em tentativas repetidas e a redução progressiva após uma virtual', () => {
    const [a] = simularArvoreEmPe(emPe, 70, 'empresa');
    const [b] = simularArvoreEmPe(emPe, 70, 'empresa');
    for (const campo of ['dPe1', 'dPe2', 'dTopo1', 'dTopo2', 'comprimento', 'volumeProjetado'] as const) expect(a![campo]).toBe(b![campo]);
    const proxima = sugerirToraVirtual(emPe, [], [a!], 150, 'empresa')!;
    expect(proxima.secao).toBe('B');
    expect(proxima.regraDiametros).toBe('menores-v1');
    for (const campo of ['dPe1', 'dPe2', 'dTopo1', 'dTopo2'] as const) expect(proxima[campo]).toBeLessThanOrEqual(a![campo] * 0.95);
    expect(a!.dPe1).toBe(47.5);
  });
  it('seleciona as três categorias exploráveis e ordena sem alterar o inventário', () => {
    const arvores = [{ ...emPe, numero: 3, categoria: 'Comercial' }, { ...emPe, numero: 2, categoria: ' Explorável ' }, emPe, { ...emPe, numero: 4, categoria: 'Substituta' }, { ...emPe, numero: 5, categoria: 'Porta semente' }];
    expect(listarArvoresEmPeParaSimular(arvores, [], [], 'A', 'empresa').map(a => a.numero)).toEqual([1, 2, 3]);
    expect(arvores.map(a => a.numero)).toEqual([3, 2, 1, 4, 5]);
  });
  it('exclui físicas ou virtuais apenas da mesma empresa e AUTEX', () => {
    const arvores = [emPe, { ...emPe, numero: 2 }, { ...emPe, numero: 3 }, { ...emPe, numero: 4 }];
    const fisicas = [{ empresa_id: 'empresa', autex: 'A', arvore: 1 }, { empresa_id: 'outra', autex: 'A', arvore: 3 }, { empresa_id: 'empresa', autex: 'B', arvore: 3 }];
    const virtuais = [...simularArvoreEmPe(arvores[1]!, 70, 'empresa'), ...simularArvoreEmPe({ ...emPe, numero: 4, autex: 'B' }, 70, 'empresa')];
    expect(listarArvoresEmPeParaSimular(arvores, fisicas, virtuais, 'A', 'empresa').map(a => a.numero)).toEqual([3, 4]);
    expect(listarArvoresEmPeParaSimular(arvores, [], [], 'A', 'outra')).toEqual([]);
    expect(listarArvoresEmPeParaSimular(arvores, [], [], 'B', 'empresa')).toEqual([]);
    expect(listarArvoresEmPeParaSimular(arvores, [], [], 'A', null)).toEqual([]);
  });
  it('exclui abate, exploração, encerramento e não abatidas', () => {
    const arvores = [{ ...emPe, abatida_em: '2026-12-10' }, { ...emPe, nao_abatida_motivo: 'OCA' }, { ...emPe, nao_abatida_em: '2026-12-10' }, { ...emPe, encerrada: true }, { ...emPe, encerrado: true }, { ...emPe, explorada: true }];
    expect(listarArvoresEmPeParaSimular(arvores, [], [], 'A', 'empresa')).toEqual([]);
  });
  it('gera primeira seção exclusivamente virtual com DAP e cubagem Smalian', () => {
    const [t] = simularArvoreEmPe(emPe, 70, 'empresa');
    expect(t).toMatchObject({ secao: 'A', tipo: 'virtual', origemEstimativa: 'dap-v2', dPe1: 47.5, dPe2: 46.5, dTopo1: 42.75, dTopo2: 41.85, percentualProjetado: 70 });
    expect(t!.volumeProjetado).toBeCloseTo(1.4, 4);
    expect(t!.comprimento).toBeLessThanOrEqual(emPe.altura);
    expect(t!.volumeProjetado).toBe(volumeTora({ d_pe1: t!.dPe1, d_pe2: t!.dPe2, d_topo1: t!.dTopo1, d_topo2: t!.dTopo2, comprimento: t!.comprimento }));
    expect(t!.id).toMatch(/^[\da-f-]{36}$/);
    expect(t).not.toHaveProperty('plaqueta');
    expect(emPe.dap).toBe(50);
  });
  it('usa DAP, não CAP, e limita o comprimento sem inventar volume para atingir a meta', () => {
    const [t] = simularArvoreEmPe({ ...emPe, dap: 20, altura: 2 }, 150, 'empresa');
    expect(t!.dPe1).toBe(19); expect(t!.comprimento).toBe(2);
    expect(t!.volumeProjetado).toBeLessThan(emPe.volume * 1.5);
    const [maior] = simularArvoreEmPe({ ...emPe, dap: 40, altura: 2 }, 150, 'empresa');
    expect(maior!.volumeProjetado).toBeGreaterThan(t!.volumeProjetado);
  });
  it.each(['dap', 'altura', 'volume'] as const)('rejeita %s ausente ou inválido sem usar CAP como substituto', campo => {
    for (const valor of [null, 0, -1, NaN, Infinity]) expect(() => simularArvoreEmPe({ ...emPe, [campo]: valor }, 70, 'empresa')).toThrow(/DAP, altura e volume/);
  });
  it('valida alvo e empresa e mantém a geração anterior independente', () => {
    for (const percentual of [0, 151, NaN]) expect(() => simularArvoreEmPe(emPe, percentual, 'empresa')).toThrow(/150/);
    expect(() => simularArvoreEmPe(emPe, 70, 'outra')).toThrow(/empresa/);
    expect(() => simularArvoreEmPe({ ...emPe, abatida_em: '2026-12-10' }, 70, 'empresa')).toThrow(/disponível/);
    expect(listarArvoresEmPeParaSimular([emPe], [], simularArvoreEmPe(emPe, 70, 'empresa'), 'A', 'empresa')).toEqual([]);
  });
});

describe("toras virtuais", () => {
  it("aceita projeção de 150% e rejeita valores fora do intervalo", () => {
    const arvore = { numero: 1, autex: "A", nome_vulgar: "Ipê", nome_cientifico: null, volume: 10, dap: 50, altura: 20 };
    const fisica = { arvore: 1, autex: "A", secao: "A", volume: 2, d_topo1: 40, d_topo2: 42, d_pe1: 45, d_pe2: 46, comprimento: 5 };
    const virtual = sugerirToraVirtual(arvore, [fisica], [], 150, "empresa")!;
    expect(virtual.percentualProjetado).toBe(150);
    [virtual.dTopo1, virtual.dTopo2, virtual.dPe1, virtual.dPe2].forEach((d, i) => {
      expect(d).toBeLessThan([40, 42, 45, 46][i]!);
      expect(d).toBeCloseTo([38, 39.9, 42.75, 43.7][i]!, 3);
    });
    expect(volumeDisponivelParaProjecao(10, 150, 2)).toBe(13);
    expect(() => sugerirToraVirtual(arvore, [fisica], [], 151, "empresa")).toThrow(/150/);
    expect(() => sugerirToraVirtual(arvore, [fisica], [], NaN, "empresa")).toThrow(/150/);
  });
  it("exporta cópia integral das simulações sem misturar empresas", async () => {
    const arvore = { numero: 1, autex: "A", nome_vulgar: "Ipê", nome_cientifico: null, volume: 10, dap: 50, altura: 20 };
    const fisica = { arvore: 1, autex: "A", secao: "A", volume: 2, d_topo1: 40, d_topo2: 42, d_pe1: 45, d_pe2: 46, comprimento: 5 };
    const virtual = sugerirToraVirtual(arvore, [fisica], [], 150, "empresa")!;
    const arquivo = backupTorasVirtuais("empresa", "A", [virtual]);
    const texto = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = () => reject(reader.error); reader.readAsText(arquivo.blob); });
    expect(JSON.parse(texto)).toMatchObject({ formato: "gestor-florestal-toras-virtuais", versao: 1, empresaId: "empresa", autex: "A", toras: [virtual] });
    expect(() => backupTorasVirtuais("outra", "A", [virtual])).toThrow();
  });
  it("continua a sequência física", () => {
    expect(proximaSecao(["A", "E"])).toBe("F");
    expect(proximaSecao(["Z"])).toBe("AA");
    expect(proximaSecao(["Z", "AA"])).toBe("AB");
  });
  it("calcula apenas o complemento para o aproveitamento projetado", () => {
    expect(volumeDisponivelParaProjecao(10, 80, 3, 2)).toBe(3);
    expect(volumeDisponivelParaProjecao(10, 50, 6)).toBe(0);
  });
  it("cria uma seção estimada sem mutar a tora física", () => {
    const fisica = { arvore: 1, autex: "A", secao: "E", volume: 2, d_topo1: 40, d_topo2: 40, d_pe1: 45, d_pe2: 45, comprimento: 5 };
    const virtual = sugerirToraVirtual({ numero: 1, autex: "A", nome_vulgar: "Ipê", nome_cientifico: null, volume: 10, dap: 50, altura: 20 }, [fisica], [], 60, "empresa");
    expect(virtual).toMatchObject({ secao: "F", percentualProjetado: 60 });
    expect(virtual!.dTopo1).toBeLessThan(fisica.d_topo1);
    expect(virtual!.dTopo2).toBeLessThan(fisica.d_topo2);
    expect(virtual!.dPe1).toBeLessThan(fisica.d_pe1);
    expect(virtual!.dPe2).toBeLessThan(fisica.d_pe2);
    expect(virtual!.volumeProjetado).toBeLessThan(4);
    expect(fisica.secao).toBe("E");
  });
  it("gera CSV de estimativas no formato de traçamento e impede duplicidade", async () => {
    const fisica = { arvore: 1, autex: "A", secao: null, volume: 2, d_topo1: 40, d_topo2: 40, d_pe1: 45, d_pe2: 45, comprimento: 5 };
    const v = sugerirToraVirtual({ numero: 1, autex: "A", nome_vulgar: "Ipê", nome_cientifico: null, volume: 10, dap: 50, altura: 20 }, [fisica], [], 60, "empresa")!;
    const arquivo = exportarVirtuaisSinaflor([v], "empresa", "A");
    expect(arquivo.nome).toContain("estimativas_virtuais");
    const conteudo = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = () => reject(reader.error); reader.readAsText(arquivo.blob); });
    expect(conteudo).toContain("Nº Árvore;Secção;Diâmetro 1 (m);Diâmetro 2 (m);Comprimento (m)\r\n1;A;");
    expect(() => exportarVirtuaisSinaflor([v, v], "empresa", "A")).toThrow(/duplicada/);
    expect(() => exportarVirtuaisSinaflor([v], "outra", "A")).toThrow();
  });
  it("exige medidas da seção imediatamente anterior", () => {
    const arvore = { numero: 1, autex: "A", nome_vulgar: "Ipê", nome_cientifico: null, volume: 10, dap: 50, altura: 20 };
    expect(() => sugerirToraVirtual(arvore, [], [], 60, "empresa")).toThrow(/seção anterior/);
    expect(() => sugerirToraVirtual(arvore, [{ arvore: 1, autex: "A", secao: "A", volume: 1, d_topo1: null, d_topo2: 40, d_pe1: 45, d_pe2: 45, comprimento: 5 }], [], 60, "empresa")).toThrow(/quatro diâmetros/);
  });
});
