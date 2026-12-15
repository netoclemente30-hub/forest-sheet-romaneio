import { useState, type FormEvent } from "react";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import {
  lerCentavos,
  moeda,
  resumoReceita,
  validarOperacao,
  type AcaoFinanceira,
  type Encargo,
  type Receita,
  type Recebimento,
} from "@/lib/financeiro-receitas";

export type RegistroEditavel =
  | { tipo: "venda"; registro: Receita; recebimentos: Recebimento[] }
  | { tipo: "encargo"; registro: Encargo };
type Props = {
  item: RegistroEditavel;
  bloqueado: boolean;
  confirmar: (acao: AcaoFinanceira, dados: unknown) => void;
  cancelar: () => void;
};
export function EditarFinanceiro({ item, bloqueado, confirmar, cancelar }: Props) {
  const venda = item.tipo === "venda" ? item.registro : null;
  const encargo = item.tipo === "encargo" ? item.registro : null;
  const [nome, setNome] = useState(venda?.cliente_nome ?? "");
  const [documento, setDocumento] = useState(venda?.cliente_documento ?? "");
  const [carga, setCarga] = useState(venda?.carga ?? "");
  const [data, setData] = useState(venda?.data ?? "");
  const [competencia, setCompetencia] = useState(encargo?.competencia.slice(0, 7) ?? "");
  const [tipo, setTipo] = useState(encargo?.tipo ?? "INSS");
  const [descricao, setDescricao] = useState(encargo?.descricao ?? "");
  const [vencimento, setVencimento] = useState(encargo?.vencimento ?? "");
  const [valor, setValor] = useState(
    ((venda?.valor_centavos ?? encargo?.valor_centavos ?? 0) / 100).toFixed(2),
  );
  const [erro, setErro] = useState("");
  const pago =
    venda && item.tipo === "venda" ? resumoReceita(venda, item.recebimentos).recebido : 0;
  function salvar(event: FormEvent) {
    event.preventDefault();
    if (bloqueado) return;
    try {
      const centavos = lerCentavos(valor);
      if (venda && item.tipo === "venda") {
        if (centavos < pago)
          throw new Error("O valor da venda não pode ser menor que o total recebido.");
        if (
          item.recebimentos.some(
            (p) => p.empresa_id === venda.empresa_id && p.receita_id === venda.id && p.data < data,
          )
        )
          throw new Error("A data da venda não pode ser posterior a um recebimento.");
        const dados = {
          receita_id: venda.id,
          cliente_nome: nome,
          cliente_documento: documento,
          carga,
          data,
          valor_centavos: centavos,
        };
        confirmar("editar_venda", validarOperacao("editar_venda", dados));
      } else if (encargo) {
        if (encargo.pago_em && centavos !== encargo.valor_centavos)
          throw new Error("O valor de um encargo já pago não pode ser alterado.");
        const dados = {
          encargo_id: encargo.id,
          competencia: `${competencia}-01`,
          tipo,
          descricao,
          valor_centavos: centavos,
          vencimento,
        };
        confirmar("editar_encargo", validarOperacao("editar_encargo", dados));
      }
      setErro("");
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Confira os dados.");
    }
  }
  return (
    <form
      className="rounded-xl border p-4 space-y-3"
      onSubmit={salvar}
      aria-label={venda ? "Editar venda" : "Editar imposto ou encargo"}
    >
      <h3 className="font-semibold">
        {venda ? "Editar venda / carga" : "Editar imposto ou encargo"}
      </h3>
      <p className="text-sm text-muted-foreground">
        A edição exige internet. O servidor confere o saldo antes de salvar.
      </p>
      {venda && (
        <p>
          Recebido nesta venda: <strong>{moeda(pago)}</strong>. Os recebimentos serão preservados.
        </p>
      )}
      {encargo?.pago_em && (
        <p role="status">
          Pago em {encargo.pago_em}. O valor e a data do pagamento serão preservados.
        </p>
      )}
      {erro && <p role="alert">{erro}</p>}
      <fieldset disabled={bloqueado} className="grid gap-3 sm:grid-cols-2">
        {venda ? (
          <>
            <label>
              Nome do cliente
              <Input
                required
                maxLength={200}
                value={nome}
                onChange={(e) => setNome(e.target.value)}
              />
            </label>
            <label>
              Documento do cliente
              <Input
                maxLength={40}
                value={documento}
                onChange={(e) => setDocumento(e.target.value)}
              />
            </label>
            <label>
              Identificação da carga
              <Input
                required
                maxLength={200}
                value={carga}
                onChange={(e) => setCarga(e.target.value)}
              />
            </label>
            <label>
              Data da venda
              <Input required type="date" value={data} onChange={(e) => setData(e.target.value)} />
            </label>
          </>
        ) : (
          <>
            <label>
              Competência
              <Input
                required
                type="month"
                value={competencia}
                onChange={(e) => setCompetencia(e.target.value)}
              />
            </label>
            <label>
              Tipo do encargo
              <select
                className="block border rounded p-2 bg-background w-full"
                value={tipo}
                onChange={(e) => setTipo(e.target.value)}
              >
                {["INSS", "FGTS", "Impostos", "Outros"].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            <label>
              Descrição
              <Input
                required
                maxLength={1000}
                value={descricao}
                onChange={(e) => setDescricao(e.target.value)}
              />
            </label>
            <label>
              Vencimento
              <Input
                required
                type="date"
                value={vencimento}
                onChange={(e) => setVencimento(e.target.value)}
              />
            </label>
          </>
        )}
        <label>
          {venda ? "Valor total vendido (R$)" : "Valor da obrigação (R$)"}
          <Input
            required
            inputMode="decimal"
            value={valor}
            readOnly={!!encargo?.pago_em}
            onChange={(e) => setValor(e.target.value)}
          />
        </label>
        <div className="flex gap-2 items-end">
          <Button type="submit">Salvar alterações</Button>
          <Button type="button" variant="outline" onClick={cancelar}>
            Cancelar
          </Button>
        </div>
      </fieldset>
    </form>
  );
}
