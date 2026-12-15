import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TelaServidorWeb } from "./TelaServidorWeb";

afterEach(() => vi.unstubAllGlobals());
describe("acesso a telas de servidor", () => {
  it("exibe a tela e alerta quando o aparelho está offline", () => {
    vi.stubGlobal("navigator", { onLine: false });
    render(
      <TelaServidorWeb titulo="Fiscal">
        <p>Conteúdo fiscal</p>
      </TelaServidorWeb>,
    );
    expect(screen.getByText("Conteúdo fiscal")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Sem conexão com o servidor");
  });
});
