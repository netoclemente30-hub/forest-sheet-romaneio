import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Capacitor } from "@capacitor/core";
import { Download, Printer } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { salvarArquivo } from "@/lib/arquivo";
import { TAMANHOS_PADRAO, tamanhoValido, type TamanhoEtiqueta } from "@/lib/etiqueta-pdf";
import {
  conteudoEtiquetaPacote,
  gerarEtiquetasPacotesPdf,
  qrPacote,
} from "@/lib/etiqueta-pacote-pdf";
import type { PacoteSerrado } from "@/lib/madeira-serrada";
import { UUID_RASTREIO } from "@/lib/rastreabilidade-serrada";
import { redeDisponivel } from "@/lib/offline/conexao";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "./ui/dialog";

const CHAVE_TAMANHO = "etiqueta-pacote-tamanho";
const chaveQualidade = (empresa: string, id: string) =>
  `etiqueta-pacote-qualidade:${empresa}:${id}`;

export function EtiquetaPacoteDialog({
  empresa,
  pacote,
  podePublicar,
  onFechar,
}: {
  empresa: string;
  pacote: PacoteSerrado;
  podePublicar: boolean;
  onFechar: () => void;
}) {
  const qc = useQueryClient();
  const [tam, setTam] = useState<TamanhoEtiqueta>({ largura: 100, altura: 70 });
  const [qualidade, setQualidade] = useState("");
  const [publicoId, setPublicoId] = useState(pacote.publico_id);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    try {
      const v = JSON.parse(localStorage.getItem(CHAVE_TAMANHO) ?? "null");
      if (v && tamanhoValido(v)) setTam(v);
      setQualidade(localStorage.getItem(chaveQualidade(empresa, pacote.id)) ?? "");
    } catch {
      /* preferências locais indisponíveis */
    }
  }, [empresa, pacote.id]);
  function escolher(t: TamanhoEtiqueta) {
    setTam(t);
    try {
      if (tamanhoValido(t)) localStorage.setItem(CHAVE_TAMANHO, JSON.stringify(t));
    } catch {
      /* segue sem lembrar */
    }
  }
  function alterarQualidade(v: string) {
    setQualidade(v);
    try {
      localStorage.setItem(chaveQualidade(empresa, pacote.id), v);
    } catch {
      /* segue sem lembrar */
    }
  }
  const alvo = { ...pacote, publico_id: publicoId };
  const conteudo = conteudoEtiquetaPacote(alvo, qualidade);

  async function publicar() {
    if (
      busy ||
      !window.confirm(
        "Publicar a ficha deste pacote para consulta por quem tiver o QR? Ela pode incluir CNPJ, dados de origem e coordenadas.",
      )
    )
      return;
    setBusy(true);
    try {
      const { data, error } = await supabase.rpc("publicar_rastreabilidade_serrada", {
        _empresa: empresa,
        _tipo: "pacote",
        _id: pacote.id,
      });
      if (error) throw new Error(error.message);
      if (typeof data !== "string" || !UUID_RASTREIO.test(data))
        throw new Error("Código público inválido.");
      setPublicoId(data);
      void qc.invalidateQueries({ queryKey: ["madeira-serrada", empresa] });
      toast.success("Ficha publicada. O QR da etiqueta já abre a consulta.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível publicar a ficha.");
    } finally {
      setBusy(false);
    }
  }
  async function gerar(acao: "baixar" | "imprimir") {
    if (busy) return;
    setBusy(true);
    try {
      const doc = await gerarEtiquetasPacotesPdf([{ pacote: alvo, qualidade }], tam);
      const blob = doc.output("blob");
      if (acao === "baixar")
        await salvarArquivo({
          blob,
          nome: `etiqueta-pacote-${pacote.numero.replace(/[^\p{L}\p{N}-]/gu, "-")}.pdf`,
        });
      else {
        const url = URL.createObjectURL(blob);
        if (!window.open(url, "_blank", "noopener"))
          toast.error("Permita abrir a nova aba para imprimir, ou baixe o PDF.");
        setTimeout(() => URL.revokeObjectURL(url), 60000);
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível gerar a etiqueta.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v) onFechar();
      }}
    >
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Etiqueta do pacote {pacote.numero}</DialogTitle>
          <DialogDescription>
            Gerada neste aparelho, mesmo sem internet. Uma etiqueta por página, no tamanho físico
            escolhido.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3 text-sm">
          <div className="grid grid-cols-2 gap-2">
            <label>
              Largura (mm)
              <Input
                type="number"
                inputMode="numeric"
                min={25}
                max={300}
                aria-label="Largura da etiqueta em mm"
                value={tam.largura || ""}
                onChange={(e) => escolher({ ...tam, largura: Number(e.target.value) })}
              />
            </label>
            <label>
              Altura (mm)
              <Input
                type="number"
                inputMode="numeric"
                min={25}
                max={300}
                aria-label="Altura da etiqueta em mm"
                value={tam.altura || ""}
                onChange={(e) => escolher({ ...tam, altura: Number(e.target.value) })}
              />
            </label>
          </div>
          <div className="flex flex-wrap gap-1">
            {TAMANHOS_PADRAO.map((t) => (
              <Button
                key={`${t.largura}x${t.altura}`}
                type="button"
                size="sm"
                variant={
                  t.largura === tam.largura && t.altura === tam.altura ? "default" : "outline"
                }
                onClick={() => escolher(t)}
              >
                {t.largura} × {t.altura}
              </Button>
            ))}
          </div>
          {!tamanhoValido(tam) && (
            <p role="alert" className="text-destructive">
              Informe largura e altura entre 25 e 300 mm.
            </p>
          )}
          <label className="block">
            Qualidade (opcional, fica guardada só neste aparelho)
            <Input
              aria-label="Qualidade do pacote"
              placeholder="Ex.: Primeira, Segunda, Exportação"
              maxLength={40}
              value={qualidade}
              onChange={(e) => alterarQualidade(e.target.value)}
            />
          </label>
          <div className="rounded-lg border p-3">
            <p className="text-lg font-bold">Pacote {conteudo.numero}</p>
            <p>
              {conteudo.especies || "Espécie não informada"}
              {conteudo.qualidade ? ` · Qualidade ${conteudo.qualidade}` : ""}
            </p>
            <ul className="my-1 divide-y">
              {conteudo.bitolas.map((b, i) => (
                <li key={i} className="py-1">
                  <strong>{b.bitola}</strong> · {b.tipo} · {b.pecas} peças
                  <span className="block text-xs text-muted-foreground">{b.comprimentos}</span>
                </li>
              ))}
            </ul>
            <p className="font-semibold">
              Total {conteudo.pecas} peças · {conteudo.volume.toFixed(4).replace(".", ",")} m³
            </p>
            <p className="break-all font-mono text-xs text-muted-foreground">{qrPacote(alvo)}</p>
          </div>
          {publicoId ? (
            <p role="status">
              Ficha publicada: o QR abre a consulta pública do pacote e das toras vinculadas.
            </p>
          ) : (
            <div role="status" className="rounded-lg border border-destructive p-3">
              <p>
                {pacote.fila_id ? "Pacote ainda não sincronizado." : "Ficha ainda não publicada."} O
                QR desta etiqueta é definitivo, mas a consulta pública só abre depois de
                sincronizar, publicar a ficha e aplicar a atualização pendente do banco. Para um QR
                que já funcione hoje, publique a ficha antes de imprimir.
              </p>
              {podePublicar && !pacote.fila_id && redeDisponivel() && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="mt-2"
                  disabled={busy}
                  onClick={() => void publicar()}
                >
                  Publicar ficha agora
                </Button>
              )}
            </div>
          )}
          <p className="text-xs text-muted-foreground">
            Na impressora térmica, imprima em tamanho real (100%), sem “ajustar à página”.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              disabled={busy || !tamanhoValido(tam)}
              onClick={() => void gerar("baixar")}
            >
              <Download />
              Baixar PDF
            </Button>
            {!Capacitor.isNativePlatform() && (
              <Button
                type="button"
                variant="outline"
                disabled={busy || !tamanhoValido(tam)}
                onClick={() => void gerar("imprimir")}
              >
                <Printer />
                Abrir para imprimir
              </Button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
