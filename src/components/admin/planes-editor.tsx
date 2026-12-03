"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Blocks,
  Coins,
  Gift,
  History,
  LayoutDashboard,
  ListChecks,
  Package,
  Save,
  Tags,
} from "lucide-react";
import { toast } from "sonner";

import { cn } from "@/lib/utils";
import {
  cambiosDeCatalogo,
  impactoDeCambio,
  type UsoNegocio,
} from "@/lib/catalogo-cambios";
import { alertasCatalogo, type AlertaCatalogo } from "@/lib/catalogo-reglas";
import {
  cupDe,
  type Catalogo,
  type ClaveModulo,
  type Funcion,
  type Pack,
  type Plan,
} from "@/lib/plans";
import { useCatalogo } from "@/providers/catalogo-provider";

import { DialogoRevisar } from "./planes/dialogo-revisar";
import { SeccionFunciones } from "./planes/seccion-funciones";
import { SeccionHistorial } from "./planes/seccion-historial";
import { SeccionModulos } from "./planes/seccion-modulos";
import { SeccionOfertas } from "./planes/seccion-ofertas";
import { SeccionPacks } from "./planes/seccion-packs";
import { SeccionPlanes } from "./planes/seccion-planes";
import type { EditorApi } from "./planes/ui";

/**
 * El catálogo de planes, editable, por pestañas.
 *
 * Antes era un acordeón con un solo botón al final: para cambiar un precio
 * había que bajar por todo el catálogo y no se veía qué quedaba pendiente. Ahora
 * cada familia tiene su pestaña y la barra de abajo dice, en todo momento,
 * cuántos cambios hay sin guardar y a quién alcanzan.
 *
 * **No se crea ni se borra nada.** Las claves —qué funciones, qué módulos, qué
 * packs existen— son el vocabulario del código. Aquí se cambian sus valores.
 *
 * Los precios se escriben en dólares y el CUP se calcula con la tasa viva; el
 * respaldo solo entra si esa fuente no responde. Los números se editan en texto
 * aparte para poder vaciar el campo sin que se vuelva un `0`.
 */

interface ResumenCatalogo {
  negociosPorPlan: Record<Plan, number>;
  ingresosModulo: Record<ClaveModulo, { negocios: number; usdMes: number }>;
  totalModulosUsd: number;
}

type Pestana =
  | "resumen"
  | "planes"
  | "modulos"
  | "packs"
  | "funciones"
  | "ofertas"
  | "historial";

const PESTANAS: { id: Pestana; texto: string; icono: typeof Gift }[] = [
  { id: "resumen", texto: "Resumen", icono: LayoutDashboard },
  { id: "planes", texto: "Planes", icono: Gift },
  { id: "modulos", texto: "Servicios sueltos", icono: Blocks },
  { id: "packs", texto: "Packs por categoría", icono: Tags },
  { id: "funciones", texto: "Funciones", icono: ListChecks },
  { id: "ofertas", texto: "Ofertas y tasa", icono: Coins },
  { id: "historial", texto: "Historial", icono: History },
];

export function PlanesEditor() {
  const cat = useCatalogo();
  const router = useRouter();

  /* La copia que se edita. Se siembra del catálogo vigente y no se vuelve a
     sincronizar sola: re-sincronizar con cada `refresh` borraría lo escrito. */
  const [borrador, setBorrador] = useState<Catalogo>(cat);
  const [pestana, setPestana] = useState<Pestana>("resumen");
  const [resumen, setResumen] = useState<ResumenCatalogo | null>(null);
  const [uso, setUso] = useState<UsoNegocio[]>([]);
  const [guardando, setGuardando] = useState(false);
  const [revisando, setRevisando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /* La versión guardada (`undefined` = aún no se sabe). Sin versión no se deja
     guardar: es lo que evita pisar lo que otro administrador guardó. */
  const [version, setVersion] = useState<string | null | undefined>(undefined);
  const [falloVersion, setFalloVersion] = useState(false);

  const [numeros, setNumeros] = useState<Record<string, string>>({});

  useEffect(() => {
    let vivo = true;
    fetch("/api/admin/planes", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error())))
      .then(
        (d: {
          catalogo: Catalogo;
          version: string | null;
          resumen?: ResumenCatalogo;
          uso?: UsoNegocio[];
        }) => {
          if (!vivo) return;
          setVersion(d.version);
          setResumen(d.resumen ?? null);
          setUso(d.uso ?? []);
          setBorrador((prev) => (prev === cat ? d.catalogo : prev));
        },
      )
      .catch(() => {
        if (vivo) setFalloVersion(true);
      });
    return () => {
      vivo = false;
    };
  }, [cat]);

  const numero = (id: string, valor: number) => numeros[id] ?? String(valor);
  const esValido = (id: string, texto: string) => {
    if (texto.trim() === "") return false;
    const n = Number(texto.replace(",", "."));
    return Number.isFinite(n) && (id === "tasaRespaldo" ? n > 0 : n >= 0);
  };
  const malo = (id: string) =>
    numeros[id] !== undefined && !esValido(id, numeros[id]!);
  const errorDe = (id: string) =>
    malo(id) ? (
      <p
        id={`${id}-error`}
        className="text-meta font-semibold text-destructive-ink"
      >
        {id === "tasaRespaldo"
          ? "Escribe un número mayor que 0."
          : "Escribe un número, 0 o más."}
      </p>
    ) : null;
  const escribirNumero = (
    id: string,
    texto: string,
    aplicar: (n: number) => void,
  ) => {
    setNumeros((prev) => ({ ...prev, [id]: texto }));
    if (esValido(id, texto)) aplicar(Number(texto.replace(",", ".")));
  };

  const cambios = useMemo(
    () => cambiosDeCatalogo(cat, borrador),
    [borrador, cat],
  );
  const alertas = useMemo(() => alertasCatalogo(borrador), [borrador]);
  const impacto = useMemo(
    () => impactoDeCambio(cat, borrador, uso),
    [borrador, cat, uso],
  );

  const limpiarNumero = (id: string) =>
    setNumeros((prev) => {
      if (!(id in prev)) return prev;
      const { [id]: _, ...resto } = prev;
      return resto;
    });

  const set = useCallback(
    (fn: (d: Catalogo) => Catalogo) => setBorrador((d) => fn(d)),
    [],
  );

  const api: EditorApi = {
    cat,
    borrador,
    set,
    numero,
    escribirNumero,
    limpiarNumero,
    malo,
    errorDe,
    uso,
    alertas,
  };

  const conError = Object.keys(numeros).filter(malo).length;
  const sucio = cambios.length > 0;

  const revisar = () => {
    if (conError > 0) {
      toast.error(
        conError === 1
          ? "Hay un número no válido (marcado en rojo). Corrígelo antes de guardar."
          : `Hay ${conError} números no válidos (marcados en rojo). Corrígelos antes de guardar.`,
      );
      return;
    }
    if (version === undefined) {
      toast.error(
        "Todavía no se pudo leer la versión guardada. Recarga la página.",
      );
      return;
    }
    setError(null);
    setRevisando(true);
  };

  const descartar = () => {
    setBorrador(cat);
    setNumeros({});
    setError(null);
  };

  /* De una alerta a su pieza: cambia de pestaña y la deja a la vista. */
  const irAPieza = (tipo: AlertaCatalogo["pieza"]["tipo"], clave: string) => {
    const destino: Record<AlertaCatalogo["pieza"]["tipo"], Pestana> = {
      plan: "planes",
      modulo: "modulos",
      pack_categoria: "packs",
      funcion: "funciones",
      tasa: "ofertas",
      oferta: "ofertas",
    };
    setPestana(destino[tipo]);
    window.setTimeout(() => {
      document
        .getElementById(`pieza-${tipo}-${clave}`)
        ?.scrollIntoView({ block: "center", behavior: "smooth" });
    }, 80);
  };

  async function guardar() {
    if (guardando || version === undefined) return;
    setGuardando(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/planes", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          ...(version ? { "x-version": version } : {}),
        },
        body: JSON.stringify(borrador),
      });
      const datos = (await res.json().catch(() => null)) as {
        catalogo?: Catalogo;
        version?: string;
        error?: string;
      } | null;

      if (!res.ok || !datos?.catalogo) {
        const mensaje = datos?.error ?? "No se pudo guardar el catálogo.";
        setError(mensaje);
        if (res.status === 409) setFalloVersion(true);
        return;
      }

      setBorrador(datos.catalogo);
      setVersion(datos.version ?? null);
      setNumeros({});
      setRevisando(false);
      toast.success("Catálogo guardado. Ya se ve en el panel del negocio.");
      router.refresh();
      /* El impacto se recalcula con lo que quedó guardado. */
      fetch("/api/admin/planes", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error())))
        .then((d: { resumen?: ResumenCatalogo; uso?: UsoNegocio[] }) => {
          setResumen(d.resumen ?? null);
          setUso(d.uso ?? []);
        })
        .catch(() => {});
    } catch {
      setError("No hubo respuesta del servidor. No se cambió nada.");
    } finally {
      setGuardando(false);
    }
  }

  /* Guardia al salir con cambios sin guardar: el navegador pide confirmar. */
  useEffect(() => {
    if (!sucio) return;
    const alSalir = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", alSalir);
    return () => window.removeEventListener("beforeunload", alSalir);
  }, [sucio]);

  const funcionesDePago = (Object.keys(borrador.funciones) as Funcion[]).filter(
    (f) => !borrador.gratis.includes(f),
  ).length;

  return (
    <>
      <div className="mb-gap-md flex flex-col gap-gap-sm">
        <div className="flex flex-wrap items-end justify-between gap-gap-sm">
          <div>
            <h1 className="font-lv-display text-title text-ink">
              Planes y precios
            </h1>
            <p className="max-w-2xl text-small text-ink-soft/75">
              Precios, nombres, lemas y qué trae cada pieza. Al guardar se ve en
              el panel del negocio, sin desplegar; los cobros ya hechos no
              cambian.
            </p>
          </div>
          {alertas.length > 0 && (
            <button
              type="button"
              onClick={() => setPestana("resumen")}
              className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl bg-amber-50 px-4 text-small font-semibold text-amber-900"
            >
              <AlertTriangle size={15} />
              {alertas.length} aviso{alertas.length === 1 ? "" : "s"} del
              catálogo
            </button>
          )}
        </div>

        {falloVersion && (
          <p className="rounded-xl bg-amber-50 px-4 py-3 text-small text-amber-900">
            No se pudo leer la versión guardada, así que no se puede guardar
            desde aquí. Recarga la página para intentarlo otra vez.
          </p>
        )}

        <nav
          aria-label="Secciones del catálogo"
          className="-mx-1 overflow-x-auto px-1"
        >
          <div className="flex w-max gap-1 rounded-2xl bg-sand/70 p-1">
            {PESTANAS.map(({ id, texto, icono: Icono }) => (
              <button
                key={id}
                type="button"
                onClick={() => setPestana(id)}
                aria-current={pestana === id ? "page" : undefined}
                className={cn(
                  "inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl px-3 text-small font-semibold transition-colors",
                  pestana === id
                    ? "bg-white text-ink shadow-sm"
                    : "text-ink-soft/75 hover:text-ink",
                )}
              >
                <Icono size={16} />
                {texto}
              </button>
            ))}
          </div>
        </nav>
      </div>

      <div className="pb-28">
        {pestana === "resumen" && (
          <Resumen
            api={api}
            resumen={resumen}
            funcionesDePago={funcionesDePago}
            irA={setPestana}
            irAPieza={irAPieza}
          />
        )}
        {pestana === "planes" && <SeccionPlanes api={api} />}
        {pestana === "modulos" && <SeccionModulos api={api} />}
        {pestana === "packs" && <SeccionPacks api={api} />}
        {pestana === "funciones" && <SeccionFunciones api={api} />}
        {pestana === "ofertas" && <SeccionOfertas api={api} />}
        {pestana === "historial" && (
          <SeccionHistorial
            version={version ?? null}
            actual={borrador}
            onRestaurada={() => {
              setNumeros({});
              router.refresh();
              fetch("/api/admin/planes", { cache: "no-store" })
                .then((r) => (r.ok ? r.json() : Promise.reject(new Error())))
                .then((d: { catalogo: Catalogo; version: string | null }) => {
                  setBorrador(d.catalogo);
                  setVersion(d.version);
                })
                .catch(() => {});
            }}
          />
        )}
      </div>

      {/* La barra de guardado: siempre visible y solo cuando hay algo que guardar. */}
      {sucio && (
        <div className="sticky bottom-0 z-30 -mx-gap-sm mt-gap-md border-t border-ink/5 bg-sand-warm/95 px-gap-sm py-gap-sm backdrop-blur-[16px] sm:mx-0 sm:rounded-2xl sm:border sm:px-gap-md">
          <div className="flex flex-col gap-gap-sm sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-lv-display text-small font-semibold text-ink">
                {cambios.length} cambio{cambios.length === 1 ? "" : "s"} sin
                guardar
              </p>
              <p className="text-meta text-ink-soft/75">
                Se aplican a la próxima renovación, no a los cobros ya hechos.
              </p>
            </div>
            <div className="flex gap-gap-sm">
              <button
                type="button"
                onClick={descartar}
                className="min-h-11 flex-1 cursor-pointer rounded-xl border border-ink/10 px-4 text-small font-semibold text-ink transition-colors hover:bg-sand sm:flex-none"
              >
                Descartar
              </button>
              <button
                type="button"
                onClick={revisar}
                disabled={conError > 0 || version === undefined}
                className="inline-flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-verde-700 px-5 text-small font-semibold text-white transition-colors hover:bg-verde-800 disabled:cursor-not-allowed disabled:opacity-60 sm:flex-none"
              >
                <Save size={16} />
                Revisar y guardar
              </button>
            </div>
          </div>
        </div>
      )}

      <DialogoRevisar
        abierto={revisando}
        cambios={cambios}
        impacto={impacto}
        alertas={alertas}
        guardando={guardando}
        error={error}
        onCerrar={() => {
          if (!guardando) setRevisando(false);
        }}
        onGuardar={() => void guardar()}
      />
    </>
  );
}

/* ── Resumen ──────────────────────────────────────────────────────────────── */

function Resumen({
  api,
  resumen,
  funcionesDePago,
  irA,
  irAPieza,
}: {
  api: EditorApi;
  resumen: ResumenCatalogo | null;
  funcionesDePago: number;
  irA: (p: Pestana) => void;
  irAPieza: (tipo: AlertaCatalogo["pieza"]["tipo"], clave: string) => void;
}) {
  const { borrador, alertas, uso } = api;
  const totalModulos = uso.reduce((t, u) => t + u.modulos.length, 0);
  const conPlan = uso.filter((u) => u.plan !== "gratis").length;

  const cifras = [
    { texto: "Negocios con plan de pago", valor: String(conPlan) },
    { texto: "Servicios sueltos contratados", valor: String(totalModulos) },
    {
      texto: "Ingreso en módulos",
      valor: `${(resumen?.totalModulosUsd ?? 0).toLocaleString("es-CU", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })} USD`,
    },
    { texto: "Funciones de pago", valor: String(funcionesDePago) },
  ];

  return (
    <div className="flex flex-col gap-gap-md">
      <section className="grid grid-cols-2 gap-gap-sm lg:grid-cols-4">
        {cifras.map((c) => (
          <div
            key={c.texto}
            className="flex flex-col gap-1 rounded-2xl border border-ink/5 bg-white p-gap-sm"
          >
            <p className="font-lv-display text-title font-bold tabular-nums text-ink">
              {c.valor}
            </p>
            <p className="text-meta text-ink-soft/75">{c.texto}</p>
          </div>
        ))}
      </section>

      <section className="flex flex-col gap-gap-sm rounded-2xl border border-ink/5 bg-white p-gap-md">
        <h2 className="font-lv-display text-body font-bold text-ink">
          Qué hay en el catálogo
        </h2>
        <ul className="grid grid-cols-1 gap-gap-xs sm:grid-cols-2">
          <Fila
            texto="Precio del plan más caro"
            valor={`${Math.max(...Object.values(borrador.packs).map((p) => p.usd))} USD`}
          />
          <Fila
            texto="Tasa en uso"
            valor={`${borrador.tasaCup.toLocaleString("es-CU")} CUP`}
          />
          <Fila
            texto="Respaldo de la tasa"
            valor={`${borrador.tasaRespaldo} CUP`}
          />
          <Fila
            texto="Ofertas"
            valor={[
              borrador.ofertas.dosPorUno.activa ? "2×1 activa" : "2×1 apagada",
              borrador.ofertas.pruebaGratis.activa
                ? `${borrador.ofertas.pruebaGratis.dias} días de prueba`
                : "prueba apagada",
            ].join(" · ")}
          />
        </ul>
      </section>

      <section className="flex flex-col gap-gap-sm rounded-2xl border border-ink/5 bg-white p-gap-md">
        <div>
          <h2 className="font-lv-display text-body font-bold text-ink">
            Cómo va cada pieza
          </h2>
          <p className="text-meta text-ink-soft/75">
            Negocios que la tienen contratada hoy y lo que deja al mes con el
            precio guardado. Los cobros ya hechos no entran.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-meta">
            <thead>
              <tr className="text-left text-ink-soft/75">
                <th className="py-1 pr-3 font-semibold">Pieza</th>
                <th className="py-1 pr-3 font-semibold">Negocios</th>
                <th className="py-1 pr-3 font-semibold">USD / mes</th>
                <th className="py-1 font-semibold">CUP / mes</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-t border-ink/5">
                <td className="py-2 pr-3">{borrador.gratisNombre}</td>
                <td className="py-2 pr-3 tabular-nums">
                  {uso.filter((u) => u.plan === "gratis").length}
                </td>
                <td className="py-2 pr-3 tabular-nums">—</td>
                <td className="py-2 tabular-nums">—</td>
              </tr>
              {(Object.keys(borrador.packs) as Pack[]).map((p) => {
                const negocios = uso.filter((u) => u.plan === p).length;
                const usd = negocios * borrador.packs[p].usd;
                return (
                  <tr key={p} className="border-t border-ink/5">
                    <td className="py-2 pr-3">{borrador.packs[p].nombre}</td>
                    <td className="py-2 pr-3 tabular-nums">{negocios}</td>
                    <td className="py-2 pr-3 tabular-nums">{usd.toFixed(2)}</td>
                    <td className="py-2 tabular-nums">
                      {cupDe(usd, borrador).toLocaleString("es-CU")}
                    </td>
                  </tr>
                );
              })}
              {(Object.keys(borrador.modulos) as ClaveModulo[]).map((m) => {
                const fila = resumen?.ingresosModulo[m];
                return (
                  <tr key={m} className="border-t border-ink/5">
                    <td className="py-2 pr-3">{borrador.modulos[m].nombre}</td>
                    <td className="py-2 pr-3 tabular-nums">
                      {fila?.negocios ?? 0}
                    </td>
                    <td className="py-2 pr-3 tabular-nums">
                      {(fila?.usdMes ?? 0).toFixed(2)}
                    </td>
                    <td className="py-2 tabular-nums">
                      {cupDe(fila?.usdMes ?? 0, borrador).toLocaleString(
                        "es-CU",
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="text-meta text-ink-soft/75">
          Tasa en uso: {borrador.tasaCup.toLocaleString("es-CU")} CUP/USD
          {borrador.tasaCupFuente === "cambiocup"
            ? " (fuente viva)"
            : " (respaldo)"}
          {borrador.tasaCupActualizadaEn
            ? ` · ${new Date(borrador.tasaCupActualizadaEn).toLocaleDateString(
                "es-CU",
                {
                  day: "2-digit",
                  month: "short",
                  year: "numeric",
                },
              )}`
            : ""}
          {" · respaldo "}
          {borrador.tasaRespaldo.toLocaleString("es-CU")} CUP/USD
        </p>
      </section>

      <section className="flex flex-col gap-gap-sm rounded-2xl border border-ink/5 bg-white p-gap-md">
        <div className="flex flex-wrap items-center justify-between gap-gap-sm">
          <h2 className="font-lv-display text-body font-bold text-ink">
            Avisos del catálogo
          </h2>
          <span className="text-meta text-ink-soft/75">
            {alertas.length === 0
              ? "Ninguno: todo lo caro ahorra y nada depende de lo que no existe."
              : `${alertas.length} cosa${alertas.length === 1 ? "" : "s"} que quizá quieras revisar`}
          </span>
        </div>
        {alertas.length > 0 && (
          <ul className="flex flex-col gap-gap-xs">
            {alertas.map((a) => (
              <li
                key={a.id}
                className={cn(
                  "rounded-xl px-3 py-2 text-meta",
                  a.gravedad === "error"
                    ? "bg-destructive/5 text-destructive-ink"
                    : "bg-amber-50/70 text-amber-900",
                )}
              >
                <p className="font-semibold">{a.mensaje}</p>
                <p className="opacity-80">{a.accion}</p>
                <button
                  type="button"
                  onClick={() => irAPieza(a.pieza.tipo, a.pieza.clave)}
                  className="mt-1 inline-flex min-h-9 cursor-pointer items-center rounded-lg bg-white/70 px-3 text-meta font-semibold text-ink transition-colors hover:bg-white"
                >
                  Ir a la pieza
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="flex flex-wrap gap-gap-sm">
        <Accion
          onClick={() => irA("planes")}
          icono={Gift}
          texto="Editar planes"
        />
        <Accion
          onClick={() => irA("modulos")}
          icono={Blocks}
          texto="Servicios sueltos"
        />
        <Accion
          onClick={() => irA("packs")}
          icono={Package}
          texto="Packs por categoría"
        />
        <Accion
          onClick={() => irA("ofertas")}
          icono={Coins}
          texto="Ofertas y tasa"
        />
      </section>
    </div>
  );
}

function Fila({ texto, valor }: { texto: string; valor: string }) {
  return (
    <li className="flex items-baseline justify-between gap-gap-sm rounded-xl bg-sand/50 px-3 py-2">
      <span className="text-meta text-ink-soft/75">{texto}</span>
      <span className="text-small font-semibold tabular-nums text-ink">
        {valor}
      </span>
    </li>
  );
}

function Accion({
  onClick,
  icono: Icono,
  texto,
}: {
  onClick: () => void;
  icono: typeof Gift;
  texto: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-ink/10 bg-white px-4 text-small font-semibold text-ink transition-colors hover:bg-sand"
    >
      <Icono size={16} className="text-verde-700" />
      {texto}
    </button>
  );
}
