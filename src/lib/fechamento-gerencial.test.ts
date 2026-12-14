import { describe, expect, it } from "vitest";
import { calcularFechamento, type FechamentoEntrada, type PagamentoParcial } from "./fechamento-gerencial";

const identidade = { empresaId: "e1", colaboradorId: "c1", competencia: "2026-12" };
const pagamento = (id: string, status: "pago" | "pendente", empresaId = "e1"): PagamentoParcial => ({
  ...identidade, empresaId, id, status, valorCentavos: 100000, dataPrevista: "2026-12-15",
  dataEfetiva: status === "pago" ? "2026-12-15" : null, forma: "pix", observacao: "",
});
const entrada = (): FechamentoEntrada => ({
  ...identidade, salarioCentavos: 300000, adicionaisCentavos: 20000,
  descontos: [{ descricao: "Conferido", valorCentavos: 30000 }],
  pagamentos: [pagamento("p1", "pago")], presencas: [],
});

describe("fechamento gerencial", () => {
  it("desconta apenas pagamentos realizados, sem dobrar a folha", () => {
    expect(calcularFechamento(entrada())).toMatchObject({ liquidoCentavos: 290000, pagoCentavos: 100000, saldoCentavos: 190000 });
    expect(calcularFechamento({ ...entrada(), pagamentos: [pagamento("p1", "pendente")] }).saldoCentavos).toBe(290000);
  });
  it("isola empresa, colaborador e competência", () => {
    const pagamentos = [pagamento("p1", "pago"), pagamento("p2", "pago", "e2"), { ...pagamento("p3", "pago"), competencia: "2026-11" }, { ...pagamento("p4", "pago"), colaboradorId: "c2" }];
    expect(calcularFechamento({ ...entrada(), pagamentos }).pagoCentavos).toBe(100000);
  });
  it("rejeita pagamentos duplicados ou sem data efetiva", () => {
    expect(() => calcularFechamento({ ...entrada(), pagamentos: [pagamento("p1", "pago"), pagamento("p1", "pago")] })).toThrow(/duplicado/);
    expect(() => calcularFechamento({ ...entrada(), pagamentos: [{ ...pagamento("p1", "pago"), dataEfetiva: null }] })).toThrow(/data efetiva/);
  });
  it("mostra faltas justificadas e pendências sem inventar descontos", () => {
    const presencas = [{ ...identidade, id: "a", data: "2026-12-01", turno: "08h" as const, status: "falta_justificada" as const, sincronizada: false }];
    const resultado = calcularFechamento({ ...entrada(), descontos: [], presencas });
    expect(resultado).toMatchObject({ descontosCentavos: 0, pendentesSincronizacao: 1, liquidoCentavos: 320000 });
  });
});
