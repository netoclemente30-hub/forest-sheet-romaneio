import { describe, expect, it } from "vitest";
import {
  avosNoAno,
  calcularAcerto,
  calcularDecimo,
  calcularFerias,
  diasDireitoFerias,
  faltasInteiras,
  periodosFerias,
  type ColaboradorProvisao,
  type PagamentoProvisao,
} from "./provisoes";
const c: ColaboradorProvisao = {
  id: "c",
  nome: "Teste",
  salario: 3000,
  admissao: "2025-01-01",
  ativo: true,
  vinculo: "clt",
};
const pago = (dados: Partial<PagamentoProvisao>): PagamentoProvisao => ({
  id: "p",
  empresa_id: "e",
  colaborador_id: "c",
  tipo: "decimo_1",
  referencia_ano_ou_periodo: "2026",
  valor_bruto: 1500,
  desconto_inss: 0,
  valor_liquido: 1500,
  dias_ferias: 0,
  abono_pecuniario: false,
  motivo_desligamento: null,
  eh_historico: true,
  chave_idempotencia: "k",
  observacoes: "",
  pago_em: "2026-11-30",
  registrado_por: "u",
  criado_em: "2026-11-30",
  ...dados,
});
describe("13º, férias e acerto", () => {
  it("bloqueia presença contraditória em vez de inventar um dia trabalhado", () => {
    expect(() =>
      faltasInteiras(
        [
          { colaborador_id: "c", data: "2026-01-17", status: "falta_dia_todo" },
          { colaborador_id: "c", data: "2026-01-17", status: "falta_justificada" },
        ],
        "c",
        "2026-01-01",
        "2026-01-31",
      ),
    ).toThrow("Presenças contraditórias");
  });
  it.each([
    [5, 30],
    [6, 24],
    [14, 24],
    [15, 18],
    [23, 18],
    [24, 12],
    [32, 12],
    [33, 0],
  ])("Art 130: %i faltas dão %i dias", (faltas, dias) =>
    expect(diasDireitoFerias(faltas)).toBe(dias),
  );
  it("avo exige pelo menos 15 dias no mês e respeita admissão", () => {
    expect(avosNoAno("2026-01-17", "2026-01-31", [], "c")).toBe(1);
    expect(avosNoAno("2026-01-18", "2026-01-31", [], "c")).toBe(0);
  });
  it("falta inteira abate dias e não duplica turnos, justificadas não contam", () => {
    const ps = [
      { colaborador_id: "c", data: "2026-01-17", status: "falta_dia_todo" },
      { colaborador_id: "c", data: "2026-01-17", status: "falta_dia_todo" },
      { colaborador_id: "c", data: "2026-01-18", status: "falta_justificada" },
      { colaborador_id: "outro", data: "2026-01-19", status: "falta_dia_todo" },
    ];
    expect(faltasInteiras(ps, "c", "2026-01-01", "2026-01-31")).toEqual(["2026-01-17"]);
    expect(avosNoAno("2026-01-17", "2026-01-31", ps, "c")).toBe(0);
  });
  it("primeira parcela é metade sem INSS; segunda abate histórico e aplica INSS integral", () => {
    const a = calcularDecimo(c, "2026-12-31", "decimo_1", [], []);
    expect(a.liquido).toBe(150000);
    expect(a.inss).toBe(0);
    const b = calcularDecimo(c, "2026-12-31", "decimo_2", [], [pago({})]);
    expect(b.bruto).toBe(150000);
    expect(b.inss).toBe(24860);
    expect(b.liquido).toBe(125140);
    expect(calcularDecimo(c, "2026-12-31", "decimo_unico", [], []).liquido).toBe(275140);
  });
  it("13º quitado não abre outra parcela", () =>
    expect(
      calcularDecimo(
        c,
        "2026-12-31",
        "decimo_1",
        [],
        [pago({ tipo: "decimo_unico", valor_liquido: 2751.4, desconto_inss: 248.6 })],
      ).liquido,
    ).toBe(0));
  it("não extrapola tabela INSS para outro ano", () =>
    expect(calcularDecimo(c, "2027-12-31", "decimo_unico", [], []).liquido).toBeNull());
  it("período anual, proporcional e alerta de concessão mantêm histórico", () => {
    const ps = periodosFerias(
      c,
      "2026-12-15",
      [],
      [
        pago({
          tipo: "ferias",
          referencia_ano_ou_periodo: "2025-01-01/2025-12-31",
          dias_ferias: 10,
        }),
      ],
    );
    expect(ps[0]).toMatchObject({
      adquirido: true,
      direito: 30,
      pagos: 10,
      saldo: 20,
      limite: "2026-12-31",
      alerta: "Prazo de concessão vence em 16 dias",
    });
    expect(ps[1]).toMatchObject({ adquirido: false, avos: 12, direito: 30 });
    expect(periodosFerias(c, "2027-01-01", [], [])[0]?.alerta).toContain("Férias vencidas");
  });
  it("férias de 30 dias têm terço e INSS; abono de dez dias não integra INSS", () => {
    const p = periodosFerias(c, "2026-12-31", [], [])[0];
    if (!p) throw Error("período ausente");
    expect(calcularFerias(c, p, "2026-12-31", 30, false)).toMatchObject({
      bruto: 400000,
      inss: 36860,
      liquido: 363140,
    });
    const ab = calcularFerias(c, p, "2026-12-31", 30, true);
    expect(ab.bruto).toBe(400000);
    expect(ab.inss).toBe(21569);
    expect(ab.liquido).toBe(378431);
    expect(() => calcularFerias(c, p, "2026-12-31", 31, false)).toThrow();
  });
  it("acerto estima FGTS separado, com multa 40%, 20% ou zero", () => {
    expect(calcularAcerto(c, "2026-12-15", "sem_justa_causa", [], [], 0, 100000).multa).toBe(40000);
    expect(calcularAcerto(c, "2026-12-15", "acordo", [], [], 0, 100000).multa).toBe(20000);
    expect(calcularAcerto(c, "2026-12-15", "pedido_demissao", [], [], 0, 100000).multa).toBe(0);
  });
  it("justa causa não paga 13º nem férias proporcionais, mantém adquiridas", () => {
    const a = calcularAcerto(c, "2026-12-15", "justa_causa", [], []);
    expect(a.itens.find((i) => i.nome === "13º proporcional restante")?.centavos).toBe(0);
    expect(a.itens.find((i) => i.nome === "Férias proporcionais")?.centavos).toBe(0);
    expect(a.itens.find((i) => i.nome === "Férias adquiridas não pagas")?.centavos).toBe(300000);
  });
  it("salário pago e acerto histórico abatem o líquido", () => {
    const base = calcularAcerto(c, "2026-12-15", "pedido_demissao", [], []);
    const a = calcularAcerto(
      c,
      "2026-12-15",
      "pedido_demissao",
      [],
      [pago({ tipo: "acerto", referencia_ano_ou_periodo: "2026-12-15", valor_liquido: 100 })],
      50000,
    );
    expect(a.liquido).toBe((base.liquido ?? 0) - 60000);
  });
});
