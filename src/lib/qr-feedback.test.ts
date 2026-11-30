import { describe, expect, it, vi } from "vitest";
import { confirmarToraQr } from "./qr-feedback";

describe("Confirmação de tora QR", () => {
  it("emite bipe mais alto que o ganho anterior 0.13 com uma única vibração", () => {
    const vibrar = vi.fn();
    const ganho = { gain: { setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() }, connect: vi.fn().mockReturnThis(), disconnect: vi.fn() };
    const som = { frequency: { value: 0 }, connect: vi.fn().mockReturnValue(ganho), start: vi.fn(), stop: vi.fn(), disconnect: vi.fn() };
    const audio = { state: "running", currentTime: 10, destination: {}, createOscillator: () => som, createGain: () => ganho } as unknown as AudioContext;
    confirmarToraQr(audio, vibrar);
    expect(vibrar).toHaveBeenCalledExactlyOnceWith(150);
    expect(ganho.gain.linearRampToValueAtTime).toHaveBeenCalledWith(0.8, 10.01);
    expect(som.start).toHaveBeenCalledTimes(1);
    expect(som.stop).toHaveBeenCalledWith(10.18);
  });
});