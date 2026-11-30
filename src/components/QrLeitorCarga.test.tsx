import { render, screen, waitFor, act, fireEvent, cleanup } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { QrLeitorCarga } from "./QrLeitorCarga";

const camera = vi.hoisted(() => ({
  ler: undefined as undefined | ((codigo: string) => void),
  start: vi.fn(), stop: vi.fn(), apply: vi.fn(),
}));
vi.mock("html5-qrcode", () => ({
  Html5QrcodeSupportedFormats: { QR_CODE: 0 },
  Html5Qrcode: class {
    isScanning = false;
    async start(...args: unknown[]) {
      camera.start(...args);
      camera.ler = args[2] as (codigo: string) => void;
      this.isScanning = true;
    }
    async stop() { this.isScanning = false; camera.stop(); }
    clear() {}
    getRunningTrackCameraCapabilities() {
      return { torchFeature: () => ({ isSupported: () => true, apply: camera.apply }) };
    }
  },
}));

describe("Leitor de carga", () => {
  const vibrar = vi.fn();
  beforeEach(() => {
    vi.clearAllMocks();
    camera.ler = undefined;
    Object.defineProperty(navigator, "vibrate", { configurable: true, value: vibrar });
  });
  afterEach(cleanup);

  it("confirma uma tora aceita com apenas um pulso de 150 ms e ignora repetição imediata", async () => {
    const aceitar = vi.fn(() => null);
    render(<QrLeitorCarga onScan={aceitar} onClose={() => {}} quantidade={0} volume={0} />);
    await waitFor(() => expect(camera.ler).toBeTypeOf("function"));
    act(() => { camera.ler?.("tora-1"); camera.ler?.("tora-1"); });
    expect(aceitar).toHaveBeenCalledTimes(1);
    expect(vibrar).toHaveBeenCalledExactlyOnceWith(150);
    act(() => camera.ler?.("tora-2"));
    expect(vibrar).toHaveBeenCalledTimes(2);
  });

  it("não vibra nem confirma uma tora recusada ou duplicada", async () => {
    render(<QrLeitorCarga onScan={() => "Plaqueta já está nesta carga."} onClose={() => {}} quantidade={1} volume={1} />);
    await waitFor(() => expect(camera.ler).toBeTypeOf("function"));
    act(() => camera.ler?.("duplicada"));
    expect(vibrar).not.toHaveBeenCalled();
  });

  it("solicita câmera traseira HD e libera o vídeo ao desmontar", async () => {
    const { unmount } = render(<QrLeitorCarga onScan={() => null} onClose={() => {}} quantidade={0} volume={0} />);
    await waitFor(() => expect(camera.start).toHaveBeenCalledTimes(1));
    expect(camera.start.mock.calls[0]?.[1]).toMatchObject({
      videoConstraints: { facingMode: "environment", width: { ideal: 1920 }, height: { ideal: 1080 } },
    });
    unmount();
    await waitFor(() => expect(camera.stop).toHaveBeenCalledTimes(1));
  });

  it("liga a lanterna apenas pelo controle da câmera", async () => {
    render(<QrLeitorCarga onScan={() => null} onClose={() => {}} quantidade={0} volume={0} />);
    fireEvent.click(await screen.findByRole("button", { name: "Ligar lanterna" }));
    await waitFor(() => expect(camera.apply).toHaveBeenCalledWith(true));
  });
});