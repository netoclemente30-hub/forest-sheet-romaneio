import type { ArquivoGerado } from "./arquivo";
import type { ClienteSalvo } from "./cadastros-empresa";
import type { Receita, Recebimento } from "./financeiro-receitas";

export type FichaCliente = {
  chave: string;
  nome: string;
  documento: string;
  vendas: Receita[];
  recebimentos: Recebimento[];
  comprado: number;
  recebido: number;
  saldo: number;
};

// Existing sales do not have a customer ID. Never merge documented and
// undocumented records merely because their names happen to match.
export function chaveCliente(nome: string, documento: string) {
  const doc = documento.replace(/[^\p{L}\p{N}]/gu, "").toLocaleUpperCase("pt-BR");
  return doc
    ? `documento:${doc}`
    : `nome:${nome.trim().replace(/\s+/g, " ").toLocaleLowerCase("pt-BR")}`;
}
export function fichasClientes(
  empresa: string,
  clientes: ClienteSalvo[],
  receitas: Receita[],
  recebimentos: Recebimento[],
): FichaCliente[] {
  const fichas = new Map<string, FichaCliente>();
  function obter(nome: string, documento: string) {
    const chave = chaveCliente(nome, documento);
    let ficha = fichas.get(chave);
    if (!ficha) {
      ficha = {
        chave,
        nome: nome.trim(),
        documento,
        vendas: [],
        recebimentos: [],
        comprado: 0,
        recebido: 0,
        saldo: 0,
      };
      fichas.set(chave, ficha);
    }
    return ficha;
  }
  for (const cliente of clientes)
    if (cliente.nome.trim()) obter(cliente.nome, cliente.documento ?? "");
  for (const venda of receitas) {
    if (venda.empresa_id !== empresa || !venda.cliente_nome.trim()) continue;
    const ficha = obter(venda.cliente_nome, venda.cliente_documento);
    ficha.vendas.push(venda);
    ficha.comprado += venda.valor_centavos;
  }
  const porVenda = new Map<string, FichaCliente>();
  for (const ficha of fichas.values())
    for (const venda of ficha.vendas) porVenda.set(venda.id, ficha);
  for (const pagamento of recebimentos) {
    if (pagamento.empresa_id !== empresa) continue;
    const ficha = porVenda.get(pagamento.receita_id);
    if (!ficha) continue;
    ficha.recebimentos.push(pagamento);
    ficha.recebido += pagamento.valor_centavos;
  }
  for (const ficha of fichas.values()) {
    ficha.saldo = ficha.comprado - ficha.recebido;
    ficha.vendas.sort((a, b) => b.data.localeCompare(a.data) || a.id.localeCompare(b.id));
    ficha.recebimentos.sort((a, b) => b.data.localeCompare(a.data) || a.id.localeCompare(b.id));
  }
  return [...fichas.values()].sort(
    (a, b) => a.nome.localeCompare(b.nome, "pt-BR") || a.chave.localeCompare(b.chave),
  );
}

export async function gerarRelatorioCliente(
  ficha: FichaCliente,
  formato: "pdf" | "excel",
): Promise<ArquivoGerado> {
  const titulo = `Ficha financeira — ${ficha.nome}`;
  const aviso = ficha.documento
    ? `Documento: ${ficha.documento}`
    : "Cliente identificado apenas pelo nome; confira possíveis homônimos.";
  const vendas = ficha.vendas.map((v) => {
    const pago = ficha.recebimentos
      .filter((r) => r.receita_id === v.id)
      .reduce((s, r) => s + r.valor_centavos, 0);
    return [v.data, v.carga, v.valor_centavos / 100, pago / 100, (v.valor_centavos - pago) / 100];
  });
  const recebimentos = ficha.recebimentos.map((r) => [
    r.data,
    ficha.vendas.find((v) => v.id === r.receita_id)?.carga ?? "",
    r.valor_centavos / 100,
    r.historico,
  ]);
  const resumo = [
    ["Total comprado", ficha.comprado / 100],
    ["Total recebido", ficha.recebido / 100],
    ["Saldo a receber", ficha.saldo / 100],
  ];
  const cabVendas = ["Data", "Carga", "Vendido (R$)", "Recebido (R$)", "Saldo (R$)"];
  const cabRecebimentos = ["Data", "Carga", "Recebido (R$)", "Histórico"];
  if (formato === "excel") {
    const XLSX = await import("xlsx");
    const wb = XLSX.utils.book_new();
    for (const [nome, linhas] of [
      ["Resumo", [[titulo], [aviso], ["Histórico completo de vendas e recebimentos"], ...resumo]],
      ["Vendas", [cabVendas, ...vendas]],
      ["Recebimentos", [cabRecebimentos, ...recebimentos]],
    ] as [string, (string | number)[][]][]) {
      const ws = XLSX.utils.aoa_to_sheet(linhas);
      ws["!cols"] = Array.from({ length: 5 }, () => ({ wch: 26 }));
      XLSX.utils.book_append_sheet(wb, ws, nome);
    }
    return {
      blob: new Blob([XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      }),
      nome: "ficha-financeira-cliente.xlsx",
    };
  }
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);
  const pdf = new jsPDF({ orientation: "landscape" });
  pdf.setFontSize(14);
  pdf.text(pdf.splitTextToSize(titulo, 265), 14, 16);
  pdf.setFontSize(9);
  pdf.text(pdf.splitTextToSize(aviso + " — Histórico completo.", 265), 14, 29);
  const dinheiro = (valor: number) =>
    valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  autoTable(pdf, {
    startY: 38,
    head: [["Indicador", "Valor"]],
    body: resumo.map(([label, valor]) => [String(label), dinheiro(Number(valor))]),
  });
  for (const [tituloSecao, cab, linhas] of [
    ["Vendas", cabVendas, vendas],
    ["Recebimentos", cabRecebimentos, recebimentos],
  ] as [string, string[], (string | number)[][]][]) {
    pdf.addPage();
    pdf.setFontSize(12);
    pdf.text(tituloSecao, 14, 16);
    autoTable(pdf, {
      startY: 23,
      head: [cab],
      body: linhas.map((linha) =>
        linha.map((celula) => (typeof celula === "number" ? dinheiro(celula) : celula)),
      ),
      styles: { fontSize: 8 },
    });
  }
  return { blob: pdf.output("blob"), nome: "ficha-financeira-cliente.pdf" };
}
