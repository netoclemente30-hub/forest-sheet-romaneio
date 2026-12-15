import type { ArquivoGerado } from "./arquivo";
import {
  moeda,
  periodoMes,
  resumoReceita,
  type Receita,
  type Recebimento,
  type Encargo,
  type TotaisFinanceiros,
} from "./financeiro-receitas";
export type DadosRelatorioFinanceiro = {
  empresa: string;
  mes: string;
  receitas: Receita[];
  recebimentos: Recebimento[];
  encargos: Encargo[];
  totais: TotaisFinanceiros;
};
export function linhasRelatorioFinanceiro(d: DadosRelatorioFinanceiro) {
  const { inicio, fim } = periodoMes(d.mes);
  const dentro = (s: string) => s >= inicio && s <= fim;
  const receitas = d.receitas.filter((r) => r.empresa_id === d.empresa);
  const recebimentos = d.recebimentos.filter((r) => r.empresa_id === d.empresa);
  const encargos = d.encargos.filter((r) => r.empresa_id === d.empresa);
  const resumo = [
    ["Total vendido no período", d.totais.vendido / 100],
    ["Recebido efetivamente no período (inclui vendas anteriores)", d.totais.recebido / 100],
    ["Saldo da carteira a receber no fim do período", d.totais.a_receber / 100],
    ["Impostos/encargos previstos por competência", d.totais.encargos_previstos / 100],
    ["Impostos/encargos pagos no período", d.totais.encargos_pagos / 100],
    ["Impostos/encargos pendentes até o fim do período", d.totais.encargos_pendentes / 100],
    [
      "Caixa: recebimentos menos impostos/encargos pagos (não inclui outras despesas/folha)",
      (d.totais.recebido - d.totais.encargos_pagos) / 100,
    ],
  ];
  return {
    inicio,
    fim,
    resumo,
    vendas: receitas
      .filter(
        (r) => dentro(r.data) || (r.data <= fim && resumoReceita(r, recebimentos, fim).saldo > 0),
      )
      .map((r) => {
        const s = resumoReceita(r, recebimentos, fim);
        return [
          r.data,
          r.cliente_nome,
          r.cliente_documento,
          r.carga,
          r.valor_centavos / 100,
          s.recebido / 100,
          s.saldo / 100,
          s.status,
        ];
      }),
    recebimentos: recebimentos
      .filter((p) => dentro(p.data))
      .map((p) => {
        const r = receitas.find((r) => r.id === p.receita_id);
        return [p.data, r?.cliente_nome ?? "", r?.carga ?? "", p.valor_centavos / 100, p.historico];
      }),
    encargos: encargos
      .filter(
        (e) =>
          dentro(e.competencia) ||
          (e.pago_em && dentro(e.pago_em)) ||
          (e.competencia <= fim && (!e.pago_em || e.pago_em > fim)),
      )
      .map((e) => [
        e.competencia.slice(0, 7),
        e.tipo,
        e.descricao,
        e.valor_centavos / 100,
        e.vencimento,
        e.pago_em && e.pago_em <= fim ? "pago" : "pendente",
        e.pago_em ?? "",
      ]),
  };
}
export async function gerarRelatorioFinanceiro(
  d: DadosRelatorioFinanceiro,
  formato: "pdf" | "excel",
): Promise<ArquivoGerado> {
  const l = linhasRelatorioFinanceiro(d);
  const aviso =
    "Conferir com o contador. Provisões de folha/13º/férias/acerto não são recolhimentos reais e não entram nos pagamentos deste relatório. Demais despesas permanecem no relatório mensal existente.";
  const titulo = `Financeiro — Receitas, impostos e encargos — ${l.inicio} a ${l.fim}`;
  const cabVendas = [
    "Data",
    "Cliente",
    "Documento",
    "Carga",
    "Vendido (R$)",
    "Recebido até fim (R$)",
    "Saldo no fim (R$)",
    "Situação",
  ];
  const cabRecebimentos = ["Data", "Cliente", "Carga", "Recebido (R$)", "Histórico"];
  const cabEncargos = [
    "Competência",
    "Tipo",
    "Descrição",
    "Valor (R$)",
    "Vencimento",
    "Situação no fim",
    "Pago em",
  ];
  if (formato === "excel") {
    const XLSX = await import("xlsx");
    const wb = XLSX.utils.book_new();
    for (const [nome, rows] of [
      ["Resumo", [[titulo], [aviso], ["Indicador", "Valor R$"], ...l.resumo]],
      ["Vendas e carteira", [cabVendas, ...l.vendas]],
      ["Recebimentos", [cabRecebimentos, ...l.recebimentos]],
      ["Impostos e encargos", [cabEncargos, ...l.encargos]],
    ] as [string, (string | number)[][]][]) {
      const ws = XLSX.utils.aoa_to_sheet(rows);
      ws["!cols"] = Array.from({ length: 8 }, () => ({ wch: 24 }));
      XLSX.utils.book_append_sheet(wb, ws, nome);
    }
    const bytes = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
    return {
      blob: new Blob([bytes], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      }),
      nome: `financeiro-${d.mes}.xlsx`,
    };
  }
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);
  const doc = new jsPDF({ orientation: "landscape" });
  doc.setFontSize(13);
  doc.text(titulo, 14, 16);
  doc.setFontSize(9);
  doc.text(doc.splitTextToSize(aviso, 268), 14, 23);
  autoTable(doc, {
    startY: 40,
    head: [["Indicador", "Valor"]],
    body: l.resumo.map(([n, v]) => [String(n), moeda(Number(v) * 100)]),
    styles: { fontSize: 9 },
  });
  for (const [tituloSecao, head, body] of [
    ["Vendas e carteira no fim do período", cabVendas, l.vendas],
    ["Recebimentos efetivos do período", cabRecebimentos, l.recebimentos],
    ["Impostos/encargos: obrigações e pagamentos", cabEncargos, l.encargos],
  ] as [string, string[], (string | number)[][]][]) {
    doc.addPage();
    doc.text(tituloSecao + ` — ${d.mes}`, 14, 16);
    autoTable(doc, {
      startY: 23,
      head: [head],
      body,
      styles: { fontSize: 8 },
      margin: { bottom: 18 },
    });
  }
  return { blob: doc.output("blob"), nome: `financeiro-${d.mes}.pdf` };
}
