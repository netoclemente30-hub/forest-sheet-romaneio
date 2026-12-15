import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { EditarFinanceiro } from "./EditarFinanceiro";
import type { Encargo, Receita, Recebimento } from "@/lib/financeiro-receitas";

const id = "11111111-1111-4111-8111-111111111111";
const venda: Receita = {
  id,
  empresa_id: "A",
  cliente_nome: "Cliente",
  cliente_documento: "",
  carga: "Carga 1",
  data: "2026-12-01",
  valor_centavos: 10000,
};
const recebimento: Recebimento = {
  id: "p",
  empresa_id: "A",
  receita_id: id,
  data: "2026-12-03",
  valor_centavos: 4000,
  historico: "entrada",
};
const encargo: Encargo = {
  id,
  empresa_id: "A",
  competencia: "2026-12-01",
  tipo: "FGTS",
  descricao: "Guia",
  valor_centavos: 2000,
  vencimento: "2026-12-20",
  pago_em: "2026-12-15",
};

describe("Edição financeira", () => {
  it("bloqueia venda abaixo do recebido e data posterior ao recebimento", () => {
    const confirmar = vi.fn();
    render(
      <EditarFinanceiro
        item={{ tipo: "venda", registro: venda, recebimentos: [recebimento] }}
        bloqueado={false}
        confirmar={confirmar}
        cancelar={vi.fn()}
      />,
    );
    fireEvent.change(screen.getByLabelText("Valor total vendido (R$)"), {
      target: { value: "39,99" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));
    expect(screen.getByRole("alert")).toHaveTextContent(/menor que o total recebido/);
    expect(confirmar).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Valor total vendido (R$)"), {
      target: { value: "80,00" },
    });
    fireEvent.change(screen.getByLabelText("Data da venda"), { target: { value: "2026-12-04" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));
    expect(screen.getByRole("alert")).toHaveTextContent(/posterior a um recebimento/);
    expect(confirmar).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Data da venda"), { target: { value: "2026-12-02" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));
    expect(confirmar).toHaveBeenCalledWith(
      "editar_venda",
      expect.objectContaining({ receita_id: id, valor_centavos: 8000, data: "2026-12-02" }),
    );
  });
  it("mantém valor e data do encargo já pago e permite corrigir descrição", () => {
    const confirmar = vi.fn();
    render(
      <EditarFinanceiro
        item={{ tipo: "encargo", registro: encargo }}
        bloqueado={false}
        confirmar={confirmar}
        cancelar={vi.fn()}
      />,
    );
    expect(screen.getByLabelText("Valor da obrigação (R$)")).toHaveAttribute("readonly");
    expect(screen.getByRole("status")).toHaveTextContent(/Pago em 2026-12-15/);
    fireEvent.change(screen.getByLabelText("Descrição"), { target: { value: "Guia corrigida" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));
    expect(confirmar).toHaveBeenCalledWith("editar_encargo", {
      encargo_id: id,
      competencia: "2026-12-01",
      tipo: "FGTS",
      descricao: "Guia corrigida",
      valor_centavos: 2000,
      vencimento: "2026-12-20",
    });
  });
  it("impede edição quando a operação está bloqueada", () => {
    render(
      <EditarFinanceiro
        item={{ tipo: "venda", registro: venda, recebimentos: [] }}
        bloqueado
        confirmar={vi.fn()}
        cancelar={vi.fn()}
      />,
    );
    expect(screen.getByRole("button", { name: "Salvar alterações" })).toBeDisabled();
  });
});
