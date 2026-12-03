"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";

import { lineasIncluye, incluyeDeModulo, type ClaveModulo } from "@/lib/plans";
import { cn } from "@/lib/utils";

import {
  alertasDe,
  Avisos,
  CampoPrecio,
  CampoTexto,
  Chapita,
  SelectorFunciones,
  Tarjeta,
  VistaPrevia,
  type EditorApi,
} from "./ui";

/**
 * Los servicios sueltos.
 *
 * Además del precio y lo que trae cada uno, aquí están las dos relaciones que
 * el catálogo no tenía: `requiere` —sin ese módulo no funciona, es una nota y
 * no una ventaja— y `alternativaA` —uno u otro, no los dos—. Se editan como
 * casillas y el guardado rechaza una alternativa que se contradiga.
 */

function Relaciones({ clave, api }: { clave: ClaveModulo; api: EditorApi }) {
  const [abierto, setAbierto] = useState(false);
  const modulo = api.borrador.modulos[clave];
  const otros = (Object.keys(api.borrador.modulos) as ClaveModulo[]).filter(
    (c) => c !== clave,
  );

  const casillas = (
    campo: "requiere" | "alternativaA",
    titulo: string,
    ayuda: string,
  ) => (
    <fieldset className="flex flex-col gap-gap-xs">
      <legend className="font-lv-display text-meta font-semibold text-ink-soft/75">
        {titulo}
      </legend>
      <p className="text-meta text-ink-soft/60">{ayuda}</p>
      <div className="grid grid-cols-1 gap-gap-xs sm:grid-cols-2">
        {otros.map((otro) => (
          <label
            key={otro}
            className="flex min-h-11 cursor-pointer items-center gap-gap-xs text-small text-ink"
          >
            <input
              type="checkbox"
              checked={modulo[campo].includes(otro)}
              onChange={(e) =>
                api.set((d) => ({
                  ...d,
                  modulos: {
                    ...d.modulos,
                    [clave]: {
                      ...d.modulos[clave],
                      [campo]: e.target.checked
                        ? [...d.modulos[clave][campo], otro]
                        : d.modulos[clave][campo].filter((x) => x !== otro),
                    },
                  },
                }))
              }
              className="size-4 shrink-0 accent-verde-500"
            />
            {api.borrador.modulos[otro].nombre}
          </label>
        ))}
      </div>
    </fieldset>
  );

  const cuenta = modulo.requiere.length + modulo.alternativaA.length;

  return (
    <div className="rounded-xl border border-ink/5">
      <button
        type="button"
        onClick={() => setAbierto((v) => !v)}
        aria-expanded={abierto}
        className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-gap-sm px-gap-sm text-left font-lv-display text-small font-semibold text-ink"
      >
        Dependencias y alternativas
        <span className="flex items-center gap-gap-xs text-meta font-normal text-ink-soft/75">
          {cuenta > 0 && <Chapita>{cuenta}</Chapita>}
          <ChevronDown
            size={16}
            className={cn("transition-transform", abierto && "rotate-180")}
          />
        </span>
      </button>
      {abierto && (
        <div className="flex flex-col gap-gap-md border-t border-ink/5 p-gap-sm">
          {casillas("requiere", "Requiere", "Sin estos módulos no funciona.")}
          {casillas(
            "alternativaA",
            "Alternativa a",
            "Uno u otro: contratar los dos no tiene sentido.",
          )}
        </div>
      )}
    </div>
  );
}

export function SeccionModulos({ api }: { api: EditorApi }) {
  const claves = Object.keys(api.borrador.modulos) as ClaveModulo[];

  return (
    <div className="flex flex-col gap-gap-md">
      <p className="text-small text-ink-soft/75">
        Se contratan uno a uno, al mes. Un módulo más caro que lo que da no se
        vende: aquí se ve cuántos negocios lo tienen y desde cuándo su precio
        cambia.
      </p>

      {claves.map((clave) => {
        const m = api.borrador.modulos[clave];
        const incluye = incluyeDeModulo(clave, api.borrador);
        const negocios = api.uso.filter((u) =>
          u.modulos.includes(clave),
        ).length;
        const alertas = alertasDe(api.alertas, "modulo", clave);

        return (
          <Tarjeta key={clave} id={`pieza-modulo-${clave}`}>
            <div className="flex flex-wrap items-start justify-between gap-gap-sm">
              <h3 className="font-lv-display text-body font-bold text-ink">
                {m.nombre}
              </h3>
              <div className="flex flex-wrap gap-gap-xs">
                <Chapita>
                  {negocios} negocio{negocios === 1 ? "" : "s"}
                </Chapita>
                {incluye.proximamente.length > 0 && (
                  <Chapita tono="aviso">
                    {incluye.proximamente.length} próximamente
                  </Chapita>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-gap-md lg:grid-cols-2">
              <div className="flex flex-col gap-gap-sm">
                <CampoTexto
                  id={`mNombre-${clave}`}
                  etiqueta="Nombre"
                  valor={m.nombre}
                  onCambio={(nombre) =>
                    api.set((d) => ({
                      ...d,
                      modulos: {
                        ...d.modulos,
                        [clave]: { ...d.modulos[clave], nombre },
                      },
                    }))
                  }
                />
                <CampoTexto
                  id={`mLema-${clave}`}
                  etiqueta="Lema"
                  valor={m.lema}
                  onCambio={(lema) =>
                    api.set((d) => ({
                      ...d,
                      modulos: {
                        ...d.modulos,
                        [clave]: { ...d.modulos[clave], lema },
                      },
                    }))
                  }
                />
                <CampoPrecio
                  id={`m-${clave}`}
                  etiqueta="Precio (USD / mes)"
                  api={api}
                  usd={m.usd}
                  onCambio={(usd) =>
                    api.set((d) => ({
                      ...d,
                      modulos: {
                        ...d.modulos,
                        [clave]: { ...d.modulos[clave], usd },
                      },
                    }))
                  }
                />
              </div>

              <VistaPrevia
                nombre={m.nombre}
                lema={m.lema}
                usd={m.usd}
                cat={api.borrador}
                incluye={lineasIncluye(incluye)}
                extra={
                  incluye.proximamente.length > 0 ? (
                    <p className="mt-gap-xs text-meta text-ink-soft/75">
                      Próximamente, sin coste extra:{" "}
                      {incluye.proximamente.join(", ")}.
                    </p>
                  ) : null
                }
              />
            </div>

            <Avisos alertas={alertas} />

            <Relaciones clave={clave} api={api} />

            <fieldset className="flex flex-col gap-gap-xs">
              <legend className="font-lv-display text-meta font-semibold text-ink-soft/75">
                Funciones
              </legend>
              <SelectorFunciones
                api={api}
                lista={m.funciones}
                onCambio={(funciones) =>
                  api.set((d) => ({
                    ...d,
                    modulos: {
                      ...d.modulos,
                      [clave]: { ...d.modulos[clave], funciones },
                    },
                  }))
                }
              />
            </fieldset>
          </Tarjeta>
        );
      })}
    </div>
  );
}
