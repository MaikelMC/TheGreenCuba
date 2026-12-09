"use client";

import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { procesarCola, pendientes } from "@/lib/offline/cola";
import { setSinRed } from "@/lib/offline/estado-red";
import { pwaActiva } from "@/lib/pwa/flag";

const INTERVALO_FLUSH_MS = 60_000;

/**
 * Aviso de «sin conexión» en los builds donde no hay PWA.
 *
 * Con la PWA activa el aviso persistente lo pinta `PwaRegister` una sola vez y
 * se queda en pantalla; este toast solo existe para los builds con
 * `NEXT_PUBLIC_PWA_ENABLED="false"`. El `id` fijo evita que el arranque sin red
 * y el evento `offline` —que llegan casi juntos— apilen dos copias iguales.
 */
/** «1 pedido», «2 reservas», «1 pedido y 1 reserva», «1 estado». */
function contar(pedidos: number, reservas: number, estados = 0): string {
  const partes: string[] = [];
  if (pedidos > 0) partes.push(`${pedidos} ${pedidos === 1 ? "pedido" : "pedidos"}`);
  if (reservas > 0) partes.push(`${reservas} ${reservas === 1 ? "reserva" : "reservas"}`);
  if (estados > 0) partes.push(`${estados} ${estados === 1 ? "estado" : "estados"}`);
  return partes.join(" y ");
}

function avisarSinRed(): void {
  if (pwaActiva()) return;
  toast("Sin conexión · Viendo datos guardados", { id: "lv-sin-conexion", duration: 5000 });
}

/**
 * Gestión del estado de conexión. No renderiza nada visible.
 *
 * - Sin conexión: lo indica la píldora de `PwaRegister`; sin PWA, un toast.
 * - Al volver: toast «De nuevo en línea» + procesa la cola de pedidos pendientes.
 * - Mantiene `sinRed()` sincronizado para NavOffline y navegar.ts.
 * - Procesa la cola al abrir la app si ya hay red.
 * - Reintenta cada 60 s si la pestaña está visible y online.
 * - Toast de aviso cuando algún pedido es rechazado (4xx) por el servidor.
 */
export function EstadoConexion() {
  const montado = useRef(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const estaOffline = !navigator.onLine;
    setSinRed(estaOffline);
    if (estaOffline) avisarSinRed();

    async function flush(mostrarToast = false) {
      if (!navigator.onLine) return;
      const cola = await pendientes();
      const nPendientes = cola.length;

      /* Cada cosa por su nombre: la cola guarda pedidos y reservas, y antes
         todo se avisaba como «pedido». */
      if (mostrarToast && nPendientes > 0) {
        const reservas = cola.filter((a) => a.tipo === "reserva").length;
        const estados = cola.filter((a) => a.tipo === "estado").length;
        toast(`Enviando ${contar(nPendientes - reservas - estados, reservas, estados)} pendiente${nPendientes === 1 ? "" : "s"}…`, {
          duration: 3000,
        });
      }

      const resultado = await procesarCola();

      /* Los estados van aparte: no hubo mensaje de WhatsApp, hubo una imagen
         que el dueño ya tiene y que no contó en la semana. */
      const estados = resultado.rechazadosEstados;
      if (estados > 0) {
        toast.error(
          `${contar(0, 0, estados)} creado${estados === 1 ? "" : "s"} sin conexión no se ${estados === 1 ? "pudo" : "pudieron"} registrar (tope de la semana o servicio apagado). La imagen la tienes igual.`,
          { duration: 8000 },
        );
      }

      const otros = resultado.rechazados - estados;
      if (otros > 0) {
        const reservas = resultado.rechazadosReservas;
        const pedidos = otros - reservas;
        toast.error(
          otros === 1
            ? `${contar(pedidos, reservas)} no pudo registrarse (sin cupo o negocio no disponible). El mensaje de WhatsApp sí salió.`
            : `${contar(pedidos, reservas)} no pudieron registrarse. Los mensajes de WhatsApp sí salieron.`,
          { duration: 8000 },
        );
      }
    }

    async function alOnline() {
      setSinRed(false);
      const cola = await pendientes();
      if (cola.length > 0) {
        await flush(true);
      } else {
        toast("De nuevo en línea.", { duration: 2000 });
      }
    }

    function alOffline() {
      setSinRed(true);
      avisarSinRed();
    }

    function alCambiarVisibilidad() {
      if (document.visibilityState === "visible") void flush();
    }

    window.addEventListener("online", alOnline);
    window.addEventListener("offline", alOffline);
    document.addEventListener("visibilitychange", alCambiarVisibilidad);

    /* Intervalo de 60 s: pedidos encolados se reenvían aunque el usuario no
       cambie de pestaña ni pierda y recupere la red. */
    const intervalo = setInterval(() => void flush(), INTERVALO_FLUSH_MS);

    if (!montado.current) {
      montado.current = true;
      void flush();
    }

    return () => {
      window.removeEventListener("online", alOnline);
      window.removeEventListener("offline", alOffline);
      document.removeEventListener("visibilitychange", alCambiarVisibilidad);
      clearInterval(intervalo);
    };
  }, []);

  return null;
}
