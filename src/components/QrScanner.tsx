import { Capacitor } from "@capacitor/core";
import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Flashlight, FlashlightOff, LoaderCircle } from "lucide-react";

export function QrScanner({ onScan, onClose, onError, ampliado = false }: { onScan: (text: string) => void; onClose: () => void; onError?: (erro: string) => void; ampliado?: boolean }) {
  const id = `qr-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const nativo = Capacitor.isNativePlatform();
  const last = useRef({ t: "", at: 0 });
  const cb = useRef(onScan);
  const fechar = useRef(onClose);
  const [erro, setErro] = useState("");
  const [fotografando, setFotografando] = useState(false);
  const ativo = useRef(false);
  const instancia = useRef<import("html5-qrcode").Html5Qrcode | null>(null);
  const falhar = useRef(onError);
  const [iniciando, setIniciando] = useState(true);
  const [temLanterna, setTemLanterna] = useState(false);
  const [lanterna, setLanterna] = useState(false);
  const [ajustando, setAjustando] = useState(false);
  falhar.current = onError;
  cb.current = onScan;
  fechar.current = onClose;

  useEffect(() => {
    let cancelado = false;
    ativo.current = true;
    let scanner: import("html5-qrcode").Html5Qrcode | undefined;
    const iniciar = async () => {
      const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import("html5-qrcode");
      if (cancelado) return;
      scanner = new Html5Qrcode(id, {
        formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE],
        verbose: false,
        useBarCodeDetectorIfSupported: !nativo,
      });
      const options = {
        fps: 20,
        qrbox: (w: number, h: number) => {
          const n = Math.floor(Math.min(w, h) * 0.85);
          return { width: n, height: n };
        },
      };
      const ler = (text: string) => {
        if (cancelado) return;
        const now = Date.now();
        if (text === last.current.t && now - last.current.at < 2500) return;
        last.current = { t: text, at: now };
        cb.current(text);
      };
      try {
        await scanner.start({ facingMode: "environment" }, {
          ...options,
          videoConstraints: { facingMode: "environment", width: { ideal: 1920 }, height: { ideal: 1080 } },
        }, ler, () => {});
      } catch (erro) {
        if (cancelado || !(erro instanceof Error) || erro.name !== "OverconstrainedError") throw erro;
        await scanner.start({ facingMode: "environment" }, options, ler, () => {});
      }
      if (cancelado) return;
      instancia.current = scanner;
      setIniciando(false);
      try { setTemLanterna(scanner.getRunningTrackCameraCapabilities().torchFeature().isSupported()); } catch { /* Aparelho sem lanterna controlável. */ }
    };
    const liberar = async () => {
      if (scanner?.isScanning) await scanner.stop();
      scanner?.clear();
      instancia.current = null;
    };
    const pronto = iniciar().catch(async (falha: unknown) => {
      if (cancelado) return;
      await liberar().catch(() => {});
      if (cancelado) return;
      setIniciando(false);
      if (!nativo && !falhar.current) { fechar.current(); return; }
      console.warn("Falha ao iniciar câmera QR", falha);
      setErro("Não foi possível iniciar o vídeo. Você pode fotografar o QR ou digitar o código.");
      falhar.current?.("Câmera indisponível. Confira a permissão da câmera ou feche e informe a plaqueta.");
    });
    return () => {
      cancelado = true;
      ativo.current = false;
      void pronto.then(liberar).catch(() => {});
    };
  }, [id, nativo]);

  async function alternarLanterna() {
    const scanner = instancia.current;
    if (!scanner || ajustando) return;
    setAjustando(true);
    try {
      await scanner.getRunningTrackCameraCapabilities().torchFeature().apply(!lanterna);
      if (ativo.current) setLanterna(!lanterna);
    } catch { if (ativo.current) setErro("Não foi possível ajustar a lanterna neste aparelho."); }
    finally { if (ativo.current) setAjustando(false); }
  }

  async function lerFoto() {
    setFotografando(true);
    try {
      const { Camera, CameraResultType, CameraSource } = await import("@capacitor/camera");
      const foto = await Camera.getPhoto({
        source: CameraSource.Camera,
        resultType: CameraResultType.Uri,
        quality: 85,
        saveToGallery: false,
      });
      if (!ativo.current) return;
      if (!foto.webPath) throw new Error("Foto indisponível.");
      const resposta = await fetch(foto.webPath);
      if (!resposta.ok) throw new Error("Não foi possível ler a foto.");
      const blob = await resposta.blob();
      const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import("html5-qrcode");
      if (!ativo.current) return;
      const scanner = new Html5Qrcode(id, {
        formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE],
        verbose: false,
        useBarCodeDetectorIfSupported: false,
      });
      let codigo: string;
      try {
        codigo = await scanner.scanFile(new File([blob], "qr." + foto.format, { type: blob.type }), false);
      } finally {
        if (ativo.current) scanner.clear();
      }
      if (ativo.current) cb.current(codigo);
    } catch (falha) {
      if (!ativo.current) return;
      const mensagem = falha instanceof Error ? falha.message : String(falha);
      if (!/cancel/i.test(mensagem)) {
        setErro("Não foi possível ler o QR na foto. Confira a permissão da câmera e enquadre o código inteiro.");
      }
    } finally {
      if (ativo.current) setFotografando(false);
    }
  }

  return (
    <div className="space-y-2">
      {iniciando && <p role="status" className="flex items-center justify-center gap-2 py-3"><LoaderCircle className="size-5 animate-spin motion-reduce:animate-none" />Abrindo câmera…</p>}
      <div id={id} className={`mx-auto w-full overflow-hidden rounded-md bg-foreground ${ampliado ? "max-w-4xl min-h-64 [&_video]:max-h-[calc(100dvh-14rem)] [&_video]:object-contain" : ""}`} />
      {temLanterna && <Button type="button" variant="outline" aria-label={lanterna ? "Desligar lanterna" : "Ligar lanterna"} aria-pressed={lanterna} disabled={ajustando} onClick={() => void alternarLanterna()}>{lanterna ? <FlashlightOff /> : <Flashlight />}Lanterna</Button>}
      {erro && <p role="alert" className="text-sm">{erro}</p>}
      {nativo && erro && (
        <Button type="button" variant="outline" disabled={fotografando} onClick={() => void lerFoto()}>
          {fotografando ? "Abrindo câmera…" : "Fotografar QR Code"}
        </Button>
      )}
    </div>
  );
}
