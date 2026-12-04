"use client";

import { useEffect } from "react";
import { ErrorState } from "@/components/ui";
import { enviarDiagnostico } from "@/lib/diagnostico/telemetria";

export default function RootError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  /* El error de render no pasa por `window.onerror`: React lo captura y pinta
     esta pantalla. Se registra aquí para que el fallo que vio el usuario quede
     en el diagnóstico, con su `digest` para cruzarlo con el servidor. */
  useEffect(() => {
    enviarDiagnostico("error", {
      mensaje: `React: ${error.message}`,
      stack: error.stack,
      digest: error.digest,
    });
  }, [error]);

  return (
    <div className="grid min-h-screen min-h-dvh place-items-center bg-sand font-lv text-ink px-gutter">
      <ErrorState
        error={error}
        reset={reset}
        description="Ocurrió un error inesperado. Tus datos siguen guardados en el dispositivo. Pulsa Reintentar o recarga la página."
      />
    </div>
  );
}
