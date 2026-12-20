import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const migration = readFileSync("drizzle/migrations/0063_edicao_financeiro.sql", "utf8");
const lerJson = (nome: string) =>
  JSON.parse(readFileSync(`drizzle/migrations/meta/${nome}`, "utf8"));

describe("migration de edição financeira", () => {
  it("encadeia a próxima migration e recarrega o esquema", () => {
    const anterior = lerJson("0062_snapshot.json");
    const atual = lerJson("0063_snapshot.json");
    const journal = lerJson("_journal.json");
    expect(atual.prevId).toBe(anterior.id);
    expect(atual.id).not.toBe(anterior.id);
    const seguinte = lerJson("0064_snapshot.json");
    expect(seguinte.prevId).toBe(atual.id);
    expect(journal.entries[63]).toMatchObject({ idx: 63, tag: "0063_edicao_financeiro" });
    expect(journal.entries[64]).toMatchObject({
      idx: 64,
      tag: "0064_aplicar_0063_e_recarregar_schema",
    });
    expect(migration.trimEnd()).toMatch(/NOTIFY pgrst, 'reload schema';$/);
  });
  it("mantém autenticação, isolamento, idempotência e travas de saldo", () => {
    expect(migration).toContain("public.pode_fiscal(_empresa)");
    expect(migration).toContain("public.has_role(auth.uid(),'admin')");
    expect(migration).toContain("pg_advisory_xact_lock");
    expect(migration).toContain("anterior.acao<>_acao OR anterior.dados<>_dados");
    expect(migration).toContain(
      "WHERE empresa_id=_empresa AND id=(_dados->>'receita_id')::uuid FOR UPDATE",
    );
    expect(migration).toContain(
      "WHERE empresa_id=_empresa AND id=(_dados->>'encargo_id')::uuid FOR UPDATE",
    );
    expect(migration).toContain("IF valor < recebido THEN");
    expect(migration).toContain("receita_id=venda.id AND data<dia");
    expect(migration).toContain("encargo.pago_em IS NOT NULL AND valor<>encargo.valor_centavos");
    expect(migration).toContain("public.registrar_evento");
  });
});
