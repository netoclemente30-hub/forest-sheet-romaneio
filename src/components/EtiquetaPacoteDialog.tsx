import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Capacitor } from "@capacitor/core";
import { Download, Printer, QrCode } from "lucide-react";
import { toast } from "sonner";
import { salvarArquivo } from "@/lib/arquivo";
import { TAMANHOS_PADRAO, tamanhoValido, type TamanhoEtiqueta } from "@/lib/etiqueta-pdf";
import {
  conteudoEtiquetaPacote,
  gerarEtiquetasPacotesPdf,
  qrPacote,
} from "@/lib/etiqueta-pacote-pdf";
import {
  ErroQrPacote,
  lerEtiquetaValidada,
  validarQrPacote,
  type EtiquetaValidada,
} from "@/lib/etiqueta-pacote-validada";
import type { PacoteSerrado } from "@/lib/madeira-serrada";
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
  // QR/PDF exist only for a label validated online now, or for the copy validated earlier.
  const [liberada, setLiberada] = useState<EtiquetaValidada | null>(null);
  const [guardada, setGuardada] = useState<EtiquetaValidada | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    try {
      const v = JSON.parse(localStorage.getItem(CHAVE_TAMANHO) ?? "null");
      if (v && tamanhoValido(v)) setTam(v);
      setQualidade(localStorage.getItem(chaveQualidade(empresa, pacote.id)) ?? "");
    } catch {
      /* preferências locais indisponíveis */
    }
    setGuardada(lerEtiquetaValidada(empresa, pacote.id, pacote.publico_id));
  }, [empresa, pacote.id, pacote.publico_id]);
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
  const etiqueta = liberada ?? guardada;
  const conteudo = conteudoEtiquetaPacote(etiqueta?.pacote ?? pacote, qualidade);

  /** Publishes the sheet (idempotent) and reads it without sign-in; nothing is created on failure. */
  async function validar() {
    if (busy) return;
    setBusy(true);
    setErro(null);
    try {
      const r = await validarQrPacote(empresa, pacote, podePublicar);
      setLiberada(r);
      if (r.armazenada) setGuardada(r);
      void qc.invalidateQueries({ queryKey: ["madeira-serrada", empresa] });
      toast.success("QR conferido: a ficha pública do pacote abre sem login.");
    } catch (e) {
      setLiberada(null);
      // The server no longer matches the stored copy: do not offer the outdated label.
      if (e instanceof ErroQrPacote && e.motivo === "divergente") setGuardada(null);
      setErro(e instanceof Error ? e.message : "Não foi possível gerar o QR do pacote.");
    } finally {
      setBusy(false);
    }
  }
  async function gerar(acao: "baixar" | "imprimir") {
    if (busy || !etiqueta) return;
    setBusy(true);
    try {
      const doc = await gerarEtiquetasPacotesPdf([{ pacote: etiqueta.pacote, qualidade }], tam);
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
            O QR é gerado só com internet, depois de o pacote sincronizar. Uma etiqueta por página,
            no tamanho físico escolhido.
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
            {etiqueta && (
              <p className="break-all font-mono text-xs text-muted-foreground">
                {qrPacote(etiqueta.pacote)}
              </p>
            )}
          </div>
          {liberada ? (
            <p role="status">
              QR conferido agora: a ficha pública deste pacote abriu sem login.
              {liberada.armazenada
                ? " A etiqueta ficou guardada neste aparelho para reimpressão sem internet."
                : " Não foi possível guardar a etiqueta neste aparelho; a reimpressão sem internet não ficará disponível."}
            </p>
          ) : guardada ? (
            <p role="status">
              Reimpressão da etiqueta conferida em{" "}
              {new Date(guardada.validadaEm).toLocaleString("pt-BR")}, com o mesmo QR. Se o pacote
              mudou depois disso, gere o QR de novo com internet.
            </p>
          ) : (
            <p role="status">
              Esta etiqueta ainda não tem QR. Ao gerar, a ficha pública do pacote é publicada
              automaticamente (pode incluir CNPJ, dados de origem e coordenadas) e a consulta é
              conferida antes de liberar a impressão. Sem internet não é possível gerar.
            </p>
          )}
          {erro && (
            <p role="alert" className="rounded-lg border border-destructive p-3 text-destructive">
              {erro}
            </p>
          )}
          <Button
            type="button"
            variant={etiqueta ? "outline" : "default"}
            disabled={busy}
            onClick={() => void validar()}
          >
            <QrCode />
            {busy
              ? "Conferindo…"
              : erro
                ? "Tentar novamente"
                : etiqueta
                  ? "Conferir QR de novo"
                  : "Gerar QR da etiqueta"}
          </Button>
          <p className="text-xs text-muted-foreground">
            Na impressora térmica, imprima em tamanho real (100%), sem “ajustar à página”.
          </p>
          {etiqueta && (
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
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
