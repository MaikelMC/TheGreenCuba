"use client";

import { ahorroDe, precioPackPorSeparado } from "@/lib/catalogo-reglas";
import {
  lineasIncluye,
  incluyeDePack,
  PACKS_ORDER,
  type Pack,
} from "@/lib/plans";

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
 * Los tres packs y la pieza Gratis.
 *
 * Cada pack dice lo que cuesta por separado y cuánto ahorra, porque el pack no
 * depende de los módulos: sin ese número, «con descuento» era una promesa que
 * nadie comprobaba. Las funciones se marcan con buscador y lo que está en
 * «Próximamente» se lista aparte.
 */

function Ahorro({ pack, api }: { pack: Pack; api: EditorApi }) {
  const sep = precioPackPorSeparado(pack, api.borrador);
  const a = ahorroDe(api.borrador.packs[pack].usd, sep.usd);

  const texto =
    a.estado === "ahorra"
      ? `Por separado costaría ${sep.usd} USD · ahorras ${a.usd} USD (${a.pct} %)`
      : a.estado === "igual"
        ? `Cuesta lo mismo que por separado (${sep.usd} USD)`
        : `Cuesta ${Math.abs(a.usd)} USD más que por separado (${sep.usd} USD)`;

  return (
    <p className="flex flex-wrap items-center gap-gap-xs text-meta text-ink-soft/75">
      <Chapita
        tono={
          a.estado === "ahorra"
            ? "ok"
            : a.estado === "igual"
              ? "aviso"
              : "error"
        }
      >
        {a.estado === "ahorra"
          ? "Ahorra"
          : a.estado === "igual"
            ? "Sin descuento"
            : "Más caro"}
      </Chapita>
      {texto}
      {sep.sinModulo.length > 0 && (
        <span className="text-ink-soft/60">
          · {sep.sinModulo.length} función
          {sep.sinModulo.length === 1 ? "" : "es"} no se puede contratar suelta
        </span>
      )}
    </p>
  );
}

function TarjetaPlan({ pack, api }: { pack: Pack; api: EditorApi }) {
  const p = api.borrador.packs[pack];
  const incluye = incluyeDePack(pack, api.borrador);
  const alertas = alertasDe(api.alertas, "plan", pack);

  return (
    <Tarjeta id={`pieza-plan-${pack}`}>
      <div className="flex flex-wrap items-start justify-between gap-gap-sm">
        <div>
          <h3 className="font-lv-display text-body font-bold text-ink">
            {p.nombre}
          </h3>
          <p className="text-meta text-ink-soft/75">{p.lema}</p>
        </div>
        <div className="flex flex-wrap gap-gap-xs">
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
            id={`pNombre-${pack}`}
            etiqueta="Nombre"
            valor={p.nombre}
            onCambio={(nombre) =>
              api.set((d) => ({
                ...d,
                packs: { ...d.packs, [pack]: { ...d.packs[pack], nombre } },
              }))
            }
          />
          <CampoTexto
            id={`pLema-${pack}`}
            etiqueta="Lema"
            valor={p.lema}
            onCambio={(lema) =>
              api.set((d) => ({
                ...d,
                packs: { ...d.packs, [pack]: { ...d.packs[pack], lema } },
              }))
            }
          />
          <CampoPrecio
            id={`p-${pack}`}
            etiqueta="Precio (USD / mes)"
            api={api}
            usd={p.usd}
            onCambio={(usd) =>
              api.set((d) => ({
                ...d,
                packs: { ...d.packs, [pack]: { ...d.packs[pack], usd } },
              }))
            }
          />
          <Ahorro pack={pack} api={api} />
        </div>

        <VistaPrevia
          nombre={p.nombre}
          lema={p.lema}
          usd={p.usd}
          cat={api.borrador}
          incluye={lineasIncluye(incluye)}
        />
      </div>

      <Avisos alertas={alertas} />

      <fieldset className="flex flex-col gap-gap-xs">
        <legend className="font-lv-display text-meta font-semibold text-ink-soft/75">
          Funciones · las que añade sobre Gratis
        </legend>
        <SelectorFunciones
          api={api}
          lista={p.funciones}
          onCambio={(funciones) =>
            api.set((d) => ({
              ...d,
              packs: { ...d.packs, [pack]: { ...d.packs[pack], funciones } },
            }))
          }
        />
      </fieldset>
    </Tarjeta>
  );
}

export function SeccionPlanes({ api }: { api: EditorApi }) {
  return (
    <div className="flex flex-col gap-gap-md">
      <Tarjeta id="pieza-plan-gratis">
        <div className="flex flex-wrap items-start justify-between gap-gap-sm">
          <div>
            <h3 className="font-lv-display text-body font-bold text-ink">
              {api.borrador.gratisNombre}
            </h3>
            <p className="text-meta text-ink-soft/75">
              Lo que trae cualquier negocio por estar en La Verde. No es un plan
              que se contrate.
            </p>
          </div>
          <Chapita>Gratis</Chapita>
        </div>

        <div className="grid grid-cols-1 gap-gap-md lg:grid-cols-2">
          <div className="flex flex-col gap-gap-sm">
            <CampoTexto
              id="gratisNombre"
              etiqueta="Nombre"
              valor={api.borrador.gratisNombre}
              onCambio={(gratisNombre) =>
                api.set((d) => ({ ...d, gratisNombre }))
              }
            />
            <CampoTexto
              id="gratisLema"
              etiqueta="Lema"
              valor={api.borrador.gratisLema}
              onCambio={(gratisLema) => api.set((d) => ({ ...d, gratisLema }))}
            />
            <div className="flex flex-col gap-gap-xs">
              <label
                htmlFor="limiteProductos"
                className="font-lv-display text-meta font-semibold text-ink-soft/75"
              >
                Productos en la carta
              </label>
              <input
                id="limiteProductos"
                type="number"
                min={1}
                step={1}
                value={api.numero(
                  "limiteProductos",
                  api.borrador.limiteProductos,
                )}
                aria-invalid={api.malo("limiteProductos")}
                onChange={(e) =>
                  api.escribirNumero("limiteProductos", e.target.value, (n) =>
                    api.set((d) => ({ ...d, limiteProductos: n })),
                  )
                }
                className="h-11 w-full cursor-text rounded-xl border border-ink/10 bg-white px-4 text-body tabular-nums text-ink outline-none focus:border-verde-400 focus:ring-2 focus:ring-verde-400/20 sm:max-w-[200px]"
              />
              {api.errorDe("limiteProductos")}
              <p className="text-meta text-ink-soft/75">
                El número que usa el código al bloquear el catálogo, no el texto
                del lema.
              </p>
            </div>
          </div>

          <VistaPrevia
            nombre={api.borrador.gratisNombre}
            lema={api.borrador.gratisLema}
            usd={0}
            cat={api.borrador}
            incluye={lineasIncluye({
              todoDe: [],
              lineas: api.borrador.gratis
                .filter((f) => api.borrador.funciones[f].disponible)
                .map((f) => ({
                  texto: api.borrador.funciones[f].texto,
                  beneficio: api.borrador.funciones[f].beneficio || null,
                })),
              proximamente: [],
              requiere: [],
            })}
          />
        </div>

        <fieldset className="flex flex-col gap-gap-xs">
          <legend className="font-lv-display text-meta font-semibold text-ink-soft/75">
            Funciones
          </legend>
          <SelectorFunciones
            api={api}
            incluirGratis
            lista={api.borrador.gratis}
            onCambio={(gratis) => api.set((d) => ({ ...d, gratis }))}
          />
        </fieldset>
      </Tarjeta>

      {PACKS_ORDER.map((pack) => (
        <TarjetaPlan key={pack} pack={pack} api={api} />
      ))}
    </div>
  );
}
