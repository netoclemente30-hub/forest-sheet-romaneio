import type { ArquivoGerado } from "./arquivo";
import type { FolhaGeral, LancamentoGeral, ProvisaoGeral } from "./relatorio-geral-dados";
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
  lancamentos?: LancamentoGeral[];
  folha?: FolhaGeral[];
  provisoes?: ProvisaoGeral[];
};
export function linhasRelatorioFinanceiro(d: DadosRelatorioFinanceiro) {
  const { inicio, fim } = periodoMes(d.mes);
  const dentro = (s: string) => s >= inicio && s <= fim;
  const receitas = d.receitas.filter((r) => r.empresa_id === d.empresa);
  const recebimentos = d.recebimentos.filter((r) => r.empresa_id === d.empresa);
  const encargos = d.encargos.filter((r) => r.empresa_id === d.empresa);
  const lancamentos = (d.lancamentos ?? []).filter(
    (x) => x.empresa_id === d.empresa && x.detalhes?.tipo_registro !== "cadastro" && dentro(x.data),
  );
  const folha = (d.folha ?? []).filter(
    (x) => x.empresa_id === d.empresa && dentro(x.data_pagamento),
  );
  const provisoes = (d.provisoes ?? []).filter(
    (x) => x.empresa_id === d.empresa && dentro(x.pago_em),
  );
  const nomes = new Map(
    (d.lancamentos ?? [])
      .filter((x) => x.empresa_id === d.empresa && x.detalhes?.colaborador_id)
      .map((x) => [x.detalhes!.colaborador_id!, x.titulo]),
  );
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
  for (const [subaba, titulo] of [
    ["funcionarios", "Folha lançada"],
    ["manejos", "Manejo lançado"],
    ["insumos", "Insumos lançados"],
    ["despesas", "Despesas lançadas"],
    ["exploracao", "Exploração lançada"],
  ]) {
    const grupo = lancamentos.filter((x) => x.subaba === subaba);
    resumo.push([
      `${titulo} — marcado pago`,
      grupo.filter((x) => x.status === "pago").reduce((s, x) => s + Number(x.valor), 0),
    ]);
    resumo.push([
      `${titulo} — pendente`,
      grupo.filter((x) => x.status === "pendente").reduce((s, x) => s + Number(x.valor), 0),
    ]);
  }
  resumo.push([
    "Folha — pagamentos confirmados no período",
    folha.reduce((s, x) => s + Number(x.valor), 0),
  ]);
  resumo.push([
    "13º, férias e acertos — pagos no período",
    provisoes.filter((x) => !x.eh_historico).reduce((s, x) => s + Number(x.valor_liquido), 0),
  ]);
  resumo.push([
    "13º, férias e acertos — histórico anterior",
    provisoes.filter((x) => x.eh_historico).reduce((s, x) => s + Number(x.valor_liquido), 0),
  ]);
  return {
    inicio,
    fim,
    resumo,
    lancamentos: lancamentos.map((x) => [
      x.data,
      x.subaba,
      x.titulo,
      x.categoria,
      x.descricao,
      Number(x.valor),
      x.status,
    ]),
    folha: folha.map((x) => [
      x.data_pagamento,
      nomes.get(x.colaborador_id) ?? x.colaborador_id,
      x.competencia,
      x.tipo,
      Number(x.valor),
      x.forma,
    ]),
    provisoes: provisoes.map((x) => [
      x.pago_em,
      nomes.get(x.colaborador_id) ?? x.colaborador_id,
      x.tipo,
      x.referencia_ano_ou_periodo,
      Number(x.valor_liquido),
      x.eh_historico ? "Histórico anterior" : "Pagamento registrado",
    ]),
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
    "Conferir com o contador. Lançamentos, pagamentos e histórico são exibidos separadamente e podem se referir à mesma obrigação. Data de lançamento não comprova a data do pagamento. Histórico anterior não é nova saída. Evite somar os quadros sem conciliação.";
  const titulo = `Relatório financeiro geral — ${l.inicio} a ${l.fim}`;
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
      [
        "Lançamentos",
        [
          ["Data", "Área", "Título", "Categoria", "Descrição", "Valor (R$)", "Situação"],
          ...l.lancamentos,
        ],
      ],
      [
        "Pagamentos folha",
        [
          ["Data pagamento", "Colaborador", "Competência", "Tipo", "Valor (R$)", "Forma"],
          ...l.folha,
        ],
      ],
      [
        "13 férias e acertos",
        [["Data", "Colaborador", "Tipo", "Referência", "Líquido (R$)", "Origem"], ...l.provisoes],
      ],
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
    [
      "Lançamentos da folha, manejo, insumos, despesas e exploração",
      ["Data", "Área", "Título", "Categoria", "Descrição", "Valor (R$)", "Situação"],
      l.lancamentos,
    ],
    [
      "Pagamentos efetivos da folha",
      ["Data", "Colaborador", "Competência", "Tipo", "Valor (R$)", "Forma"],
      l.folha,
    ],
    [
      "13º, férias e acertos — pagamentos e histórico",
      ["Data", "Colaborador", "Tipo", "Referência", "Líquido (R$)", "Origem"],
      l.provisoes,
    ],
  ] as [string, string[], (string | number)[][]][]) {
    doc.addPage();
    doc.text(tituloSecao + ` — ${d.mes}`, 14, 16);
    autoTable(doc, {
      startY: 23,
      head: [head],
      body: body.map((row) =>
        row.map((cell) => (typeof cell === "number" ? moeda(Math.round(cell * 100)) : cell)),
      ),
      styles: { fontSize: 8 },
      margin: { bottom: 18 },
    });
  }
  return { blob: doc.output("blob"), nome: `financeiro-${d.mes}.pdf` };
}
