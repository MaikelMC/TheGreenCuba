"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { BadgeCheck } from "lucide-react";
import { EASE } from "@/lib/motion";

/* Confeti fijo, sin azar: el mismo dibujo en servidor y cliente y nada que
   hidratar distinto. Doce puntos en corona, alternando distancia y color. */
const PUNTOS = Array.from({ length: 12 }, (_, i) => {
  const ang = (i * 30 * Math.PI) / 180;
  const dist = i % 2 === 0 ? 120 : 90;
  return {
    x: Math.round(Math.cos(ang) * dist),
    y: Math.round(Math.sin(ang) * dist),
    color: ["bg-lv-blue", "bg-verde-400", "bg-lv-amber"][i % 3],
    size: i % 2 === 0 ? "size-2.5" : "size-2",
  };
});

/**
 * El aviso de bienvenida del sello: se enseña **una vez por dispositivo** al
 * dueño que abre La Verde con el negocio ya verificado (contrató un plan o
 * servicio, o la administración le encendió el sello).
 *
 * La marca de «ya visto» vive en `localStorage`, por negocio: no hace falta una
 * columna ni una ruta para un aviso que se ve una vez. Coste: quien cambia de
 * móvil lo vuelve a ver. Con `prefers-reduced-motion` sale sin animación.
 */
export function CelebracionSello({
  negocioId,
  nombre,
  activo,
}: {
  negocioId: string;
  nombre: string;
  /** `place.selloVerificado`, ya resuelto por el servidor. */
  activo: boolean;
}) {
  const [abierto, setAbierto] = useState(false);
  const quieta = useReducedMotion();
  const clave = `lv-sello-visto:${negocioId}`;

  useEffect(() => {
    if (!activo) return;
    try {
      if (localStorage.getItem(clave)) return;
    } catch {
      return; // sin almacenamiento no se puede recordar: mejor no insistir
    }
    setAbierto(true);
  }, [activo, clave]);

  function cerrar() {
    setAbierto(false);
    try {
      localStorage.setItem(clave, "1");
    } catch {
      /* Se vuelve a enseñar la próxima vez; no es grave. */
    }
  }

  useEffect(() => {
    if (!abierto) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && cerrar();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abierto]);

  return (
    <AnimatePresence>
      {abierto && (
        <motion.div
          key="sello"
          role="dialog"
          aria-modal="true"
          aria-labelledby="sello-titulo"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
          onClick={cerrar}
          className="fixed inset-0 z-[500] grid place-items-center bg-ink/60 p-gutter"
        >
          <motion.div
            initial={quieta ? false : { scale: 0.9, y: 24, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            transition={{ duration: 0.4, ease: EASE }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-4xl bg-white p-gap-xl text-center shadow-card"
          >
            <div className="relative mx-auto grid size-32 place-items-center">
              {!quieta && (
                <>
                  {[0, 0.25].map((retraso) => (
                    <motion.span
                      key={retraso}
                      aria-hidden
                      className="absolute inset-4 rounded-full border-2 border-lv-blue"
                      initial={{ scale: 0.6, opacity: 0.7 }}
                      animate={{ scale: 2.2, opacity: 0 }}
                      transition={{
                        duration: 1.4,
                        delay: 0.35 + retraso,
                        ease: "easeOut",
                        repeat: 1,
                      }}
                    />
                  ))}
                  {PUNTOS.map((p, i) => (
                    <motion.span
                      key={i}
                      aria-hidden
                      className={`absolute rounded-full ${p.color} ${p.size}`}
                      initial={{ x: 0, y: 0, scale: 0, opacity: 1 }}
                      animate={{ x: p.x, y: p.y, scale: [0, 1.2, 0], opacity: [1, 1, 0] }}
                      transition={{ duration: 1.1, delay: 0.45, ease: "easeOut" }}
                    />
                  ))}
                </>
              )}
              <motion.span
                className="relative grid size-24 place-items-center"
                initial={quieta ? false : { scale: 0, rotate: -40 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ type: "spring", stiffness: 260, damping: 14, delay: 0.15 }}
              >
                <BadgeCheck
                  strokeWidth={1.8}
                  className="size-full fill-lv-blue text-white drop-shadow-sm"
                />
              </motion.span>
            </div>

            <h2
              id="sello-titulo"
              className="mt-gap-md font-lv-display text-h3 font-bold leading-tight tracking-[-0.015em] text-ink text-balance"
            >
              ¡{nombre} ya es un negocio verificado!
            </h2>
            <p className="mt-gap-xs text-small text-ink-soft/75">
              Tu logo lleva la insignia azul en la ficha y en el mapa. Quien no te
              conoce ve que puede confiar.
            </p>
            <button
              type="button"
              onClick={cerrar}
              autoFocus
              className="mt-gap-lg inline-flex min-h-11 w-full items-center justify-center rounded-full bg-verde-400 px-gap-lg font-lv-display text-small font-semibold !text-verde-950 transition duration-500 ease-outquint hover:bg-verde-300 active:scale-[0.98]"
            >
              Genial
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
