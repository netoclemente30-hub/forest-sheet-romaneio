import { useState } from "react";
import { Camera } from "lucide-react";
import { QrLeitorCarga } from "./QrLeitorCarga";
import { Button } from "./ui/button";

export function BipagemCarga({ onScan, quantidade = 0, volume = 0 }: { onScan: (codigo: string) => string | null; quantidade?: number; volume?: number }) {
  const [aberta, setAberta] = useState(false);

  return <div className="space-y-2">
    <Button type="button" variant="outline" onClick={() => setAberta(!aberta)}>
      <Camera />{aberta ? "Finalizar bipagem" : "Bipar Carga (Leitura Contínua)"}
    </Button>
    {aberta && <QrLeitorCarga onScan={onScan} quantidade={quantidade} volume={volume} onClose={() => setAberta(false)} />}
  </div>;
}
