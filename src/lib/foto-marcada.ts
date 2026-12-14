import logoFotoOffline from "@/assets/icon-512-foto.png?inline";
import type { FotoGeorreferenciada } from "./campo-local";

function carregarImagem(blob: Blob): Promise<ImageBitmap> {
  return createImageBitmap(blob);
}

function desenharImagem(ctx: CanvasRenderingContext2D, imagem: ImageBitmap, x: number, y: number, largura: number, altura: number) {
  const escala = Math.min(largura / imagem.width, altura / imagem.height);
  const w = imagem.width * escala, h = imagem.height * escala;
  ctx.drawImage(imagem, x + (largura - w) / 2, y + (altura - h) / 2, w, h);
}

/** Cria uma cópia JPG marcada. O Blob original da foto nunca é alterado. */
export async function criarFotoMarcada(foto: FotoGeorreferenciada, nomeRastro: string): Promise<Blob> {
  const imagem = await carregarImagem(foto.blob);
  try {
    const canvas = document.createElement("canvas");
    canvas.width = imagem.width; canvas.height = imagem.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Não foi possível preparar a marca da foto.");
    ctx.drawImage(imagem, 0, 0);

    const escala = Math.max(1, imagem.width / 900);
    const margem = Math.round(16 * escala), altura = Math.min(imagem.height * 0.24, 110 * escala);
    const topo = imagem.height - altura;
    ctx.fillStyle = "rgba(8, 24, 16, 0.82)";
    ctx.fillRect(0, topo, imagem.width, altura);

    const caixaLogo = Math.min(altura - margem * 2, 70 * escala);
    try {
      // URL data: incorporada no bundle; não depende de rede ou cache remoto.
      const resposta = await fetch(logoFotoOffline);
      if (resposta.ok) {
        const logo = await carregarImagem(await resposta.blob());
        try { desenharImagem(ctx, logo, margem, topo + (altura - caixaLogo) / 2, caixaLogo, caixaLogo); }
        finally { logo.close(); }
      }
    } catch { /* Marca textual e coordenadas continuam disponíveis offline. */ }

    const x = margem + caixaLogo + margem;
    const fonte = Math.max(12, Math.round(16 * escala));
    ctx.fillStyle = "#fff";
    ctx.textBaseline = "top";
    ctx.font = `700 ${fonte}px system-ui, sans-serif`;
    ctx.fillText("GESTOR FLORESTAL", x, topo + margem);
    ctx.font = `${Math.max(11, Math.round(13 * escala))}px system-ui, sans-serif`;
    const coordenadas = `GPS ${foto.lat.toFixed(6)}, ${foto.lng.toFixed(6)}${foto.precisao == null ? "" : ` · ±${Math.round(foto.precisao)} m`}`;
    ctx.fillText(coordenadas, x, topo + margem + fonte + Math.round(4 * escala), Math.max(20, imagem.width - x - margem));
    const data = new Date(foto.capturadaEm);
    const horario = Number.isNaN(data.getTime()) ? foto.capturadaEm : data.toLocaleString("pt-BR");
    ctx.fillText(`${nomeRastro} · ${horario}`, x, topo + margem + fonte * 2 + Math.round(10 * escala), Math.max(20, imagem.width - x - margem));
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("Não foi possível gerar a foto com coordenadas.")), "image/jpeg", 0.92));
  } finally { imagem.close(); }
}
