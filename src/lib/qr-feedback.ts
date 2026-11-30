/** Confirma apenas uma tora aceita, nunca uma leitura recusada. */
export function confirmarToraQr(audio: AudioContext | null, vibrar: (duracao: number) => unknown) {
  try { vibrar(150); } catch { /* Vibração não é suportada em todos os aparelhos. */ }
  if (!audio || audio.state !== "running") return;
  const som = audio.createOscillator();
  const ganho = audio.createGain();
  const inicio = audio.currentTime;
  som.frequency.value = 1500;
  ganho.gain.setValueAtTime(0, inicio);
  ganho.gain.linearRampToValueAtTime(0.8, inicio + 0.01);
  ganho.gain.setValueAtTime(0.8, inicio + 0.16);
  ganho.gain.linearRampToValueAtTime(0, inicio + 0.18);
  som.connect(ganho).connect(audio.destination);
  som.start(inicio);
  som.stop(inicio + 0.18);
  som.onended = () => { som.disconnect(); ganho.disconnect(); };
}