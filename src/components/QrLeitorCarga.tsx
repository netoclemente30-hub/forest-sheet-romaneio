import { useEffect, useRef, useState } from "react";
import { Volume2, X } from "lucide-react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { QrScanner } from "@/components/QrScanner";
import { confirmarToraQr } from "@/lib/qr-feedback";
import { fmtM3 } from "@/lib/volume";

export function QrLeitorCarga({ onScan, onClose, quantidade, volume }: {
  onScan: (codigo: string) => string | null;
  onClose: () => void;
  quantidade: number;
  volume: number;
}) {
  const [mensagem, setMensagem] = useState("");
  const [recusada, setRecusada] = useState(false);
  const audio = useRef<AudioContext | null>(null);
  useEffect(() => {
    try {
      audio.current = new AudioContext();
      void audio.current.resume().catch(() => {});
    } catch { /* Sem áudio, a câmera e a confirmação visual continuam. */ }
    return () => {
      const ctx = audio.current;
      audio.current = null;
      void ctx?.close().catch(() => {});
    };
  }, []);

  function ler(codigo: string) {
    const aviso = onScan(codigo);
    setRecusada(!!aviso);
    setMensagem(aviso ?? "Tora adicionada à carga.");
    if (aviso) return;
    confirmarToraQr(audio.current, (duracao) => navigator.vibrate?.(duracao));
  }

  async function testarSom() {
    try {
      audio.current ??= new AudioContext();
      await audio.current.resume();
      confirmarToraQr(audio.current, () => {});
    } catch { setMensagem("Som indisponível neste aparelho."); }
  }

  return <Dialog open onOpenChange={(aberto) => { if (!aberto) onClose(); }}>
    <DialogContent aria-describedby={undefined} className="inset-0 flex h-dvh max-w-none translate-x-0 translate-y-0 flex-col gap-0 rounded-none border-0 p-0 sm:rounded-none [&>button]:hidden">
      <header className="flex shrink-0 items-center justify-between gap-2 border-b px-4 py-3">
        <div className="min-w-0">
          <DialogTitle>Ler toras da carga</DialogTitle>
          <DialogDescription className="mt-1 tabular-nums">{quantidade} toras · {fmtM3(volume)} m³ físico</DialogDescription>
        </div>
        <div className="flex shrink-0 gap-1">
          <Button size="icon" variant="outline" aria-label="Testar bipe" title="Testar bipe" onClick={() => void testarSom()}><Volume2 /></Button>
          <Button size="icon" variant="outline" aria-label="Fechar câmera" title="Fechar câmera" onClick={onClose}><X /></Button>
        </div>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        <QrScanner onScan={ler} onClose={onClose} onError={(erro) => { setRecusada(true); setMensagem(erro); }} ampliado />
      </div>
      <p role="status" className={`min-h-16 shrink-0 border-t px-4 py-4 text-center font-semibold ${recusada ? "text-destructive" : "text-primary"}`}>{mensagem || "Aguardando QR Code…"}</p>
    </DialogContent>
  </Dialog>;
}