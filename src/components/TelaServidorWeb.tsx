import { useEffect, useState, type ReactNode } from "react";

/** A navegação permanece acessível; operações remotas exigem conexão. */
export function TelaServidorWeb({ children, titulo }: { children: ReactNode; titulo: string }) {
  const [online, setOnline] = useState(() => typeof navigator === "undefined" || navigator.onLine);
  useEffect(() => {
    const atualizar = () => setOnline(navigator.onLine);
    window.addEventListener("online", atualizar);
    window.addEventListener("offline", atualizar);
    return () => {
      window.removeEventListener("online", atualizar);
      window.removeEventListener("offline", atualizar);
    };
  }, []);
  return (
    <>
      {!online && (
        <p role="status" className="rounded border border-amber-500 p-3 text-sm">
          {titulo}: Sem conexão com o servidor.
        </p>
      )}
      {children}
    </>
  );
}
