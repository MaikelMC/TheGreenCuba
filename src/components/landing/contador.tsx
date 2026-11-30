"use client";

import { useEffect, useRef } from "react";

/**
 * Un número que cuenta desde cero cuando entra en pantalla.
 *
 * El HTML del servidor ya trae la cifra final: sin JavaScript, o con
 * movimiento reducido, se ve tal cual. Solo si el número está **fuera** de la
 * pantalla al cargar se pone a cero —nadie ve ese cambio— y cuenta hasta su
 * valor al aparecer, una sola vez, con la misma curva `ease-outquint` del
 * sistema. Si ya se veía al cargar, no se toca: un número que salta a cero
 * delante de ti parece un fallo.
 */
export function Contador({ valor, duracion = 1100 }: { valor: number; duracion?: number }) {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const formato = (n: number) => Math.round(n).toLocaleString("es-CU");
    const reducido = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const rect = el.getBoundingClientRect();
    const visible = rect.top < window.innerHeight && rect.bottom > 0;
    if (reducido || visible || typeof IntersectionObserver === "undefined") return;

    el.textContent = formato(0);
    let frame = 0;
    const observer = new IntersectionObserver(
      ([entrada]) => {
        if (!entrada?.isIntersecting) return;
        observer.disconnect();
        const inicio = performance.now();
        const paso = (ahora: number) => {
          const t = Math.min(1, (ahora - inicio) / duracion);
          const curva = 1 - Math.pow(1 - t, 5);
          el.textContent = formato(valor * curva);
          if (t < 1) frame = requestAnimationFrame(paso);
        };
        frame = requestAnimationFrame(paso);
      },
      { threshold: 0.4 },
    );
    observer.observe(el);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [valor, duracion]);

  return (
    <span ref={ref} className="tabular-nums">
      {valor.toLocaleString("es-CU")}
    </span>
  );
}
