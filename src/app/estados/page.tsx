import Link from "next/link";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { ArrowLeft } from "lucide-react";

import { EstadosCliente } from "@/app/estados/estados-cliente";
import { usuarioDeEstados } from "@/app/estados/usuario";
import { siteConfig } from "@/config/site";
import { trackEvent } from "@/lib/analytics/events";
import { db } from "@/lib/db";
import { places } from "@/lib/db/schema";
import { negocioConEstados } from "@/app/estados/negocio";
import { usoDeLaSemana } from "@/lib/estados-server";
import { hoyCuba } from "@/lib/estados/dia";
import {
  categoriasRecientes,
  horaDeApertura,
  monedaDelNegocio,
  productosConCategoria,
  type CupoReservas,
  type DatosV2,
} from "@/lib/estados/datos-negocio";
import { estadoCocina } from "@/lib/ficha/cocina";
import type { EntregaConfig } from "@/lib/ficha/entrega";
import type { Horario } from "@/lib/ficha/horario";
import { funcionesDeNegocio } from "@/lib/plans-server";
import { getEstadosEntitlements } from "@/lib/estados-entitlements-server";
import { ocupacionDesde } from "@/lib/reservas-server";
import { FRASE_POR_DEFECTO, frasePorId } from "@/lib/estados/frases";
import type { PosterBrand } from "@/lib/poster-engine";
import { fichaPath } from "@/lib/structured-data";

/**
 * El flujo de los estados, con el negocio resuelto en el servidor.
 *
 * Solo se abre con las dos condiciones a la vez: el interruptor de despliegue
 * (`places.estados_whatsapp_activo`) **y** la función del catálogo. El
 * interruptor por sí solo no concede nada, y la función sin interruptor tampoco:
 * es el piloto, no un servicio público todavía.
 *
 * Aquí se resuelve lo que el cliente no puede saber sin consultar: el tope del
 * plan, los estados ya usados en la semana de Cuba y el día de hoy. El alta vive
 * en `/api/business/estados`, que vuelve a comprobar permiso, plan y tope.
 *
 * El negocio se elige entre los que la cuenta puede llevar. Un trabajador
 * necesita además el permiso `estados`; el dueño y un administrador pasan sin
 * consultar la lista, como en el resto del panel.
 */
export default async function EstadosPage({
  searchParams,
}: {
  searchParams: Promise<{ negocio?: string; frase?: string }>;
}) {
  const user = await usuarioDeEstados();
  if (!user) redirect("/login?next=/estados");

  const params = await searchParams;
  const negocio = await negocioConEstados(user, params.negocio?.trim());
  if (!negocio) return <SinEstados />;

  const frase = frasePorId(params.frase) ?? FRASE_POR_DEFECTO;
  const marca: PosterBrand = {
    nombre: negocio.nombre,
    /* El logo va por el endpoint propio: la URL del bucket contamina el canvas
       y hace fallar `toBlob` al final del flujo. */
    logoUrl: `/api/business/estados/logo?placeId=${encodeURIComponent(negocio.id)}&lado=512`,
    colorMarca: negocio.colorMarca,
    /* El QR necesita una URL absoluta: un `/santiago-de-cuba/...` escaneado no
       lleva a ningún sitio. */
    fichaUrl: `${siteConfig.url.replace(/\/$/, "")}${fichaPath(negocio)}`,
  };

  trackEvent({
    type: "estado_editor_abierto",
    userId: user.id,
    businessId: negocio.id,
    metadata: { frase: frase.id },
  });

  const hoy = hoyCuba();
  const [uso, datos] = await Promise.all([
    usoDeLaSemana(negocio.id),
    datosDelNegocio(negocio.id, hoy),
  ]);

  return (
    <EstadosCliente
      negocio={marca}
      placeId={negocio.id}
      fraseInicial={frase}
      hoy={hoy}
      tope={uso.tope}
      usadas={uso.usadas}
      reservas={datos.reservas}
      productos={datos.productos}
      v2={negocio.plantillasV2}
      fase2={negocio.fase2}
      bloqueados={
        negocio.fase2 && !(await getEstadosEntitlements(negocio.id)).unlocked
          ? ["menu", "destacado", "oferta"]
          : []
      }
      datosV2={negocio.plantillasV2 ? datos.v2 : undefined}
    />
  );
}

/**
 * Lo que el estado toma prestado del negocio, en solo lectura: el cupo de
 * Reservas (si el plan lo incluye y el negocio tiene aforo) y los productos
 * disponibles de la carta. Si algo falla, el flujo sigue a mano.
 */
async function datosDelNegocio(
  placeId: string,
  hoy: string,
): Promise<{
  reservas: CupoReservas | null;
  productos: string[];
  v2?: DatosV2;
}> {
  try {
    const [[fila], funciones] = await Promise.all([
      db
        .select({
          aceptaReservas: places.aceptaReservas,
          aforo: places.aforoDiarioPersonas,
          menu: places.menu,
          horario: places.horario,
          entrega: places.entrega,
          currencies: places.currencies,
        })
        .from(places)
        .where(eq(places.id, placeId))
        .limit(1),
      funcionesDeNegocio(placeId),
    ]);
    if (!fila) return { reservas: null, productos: [] };

    const conReservas =
      funciones.has("reservas_whatsapp") &&
      fila.aceptaReservas &&
      Boolean(fila.aforo);

    const menu = fila.menu ?? [];
    const productos = productosConCategoria(menu);
    const entrega = (fila.entrega as EntregaConfig | null) ?? null;
    const horario = (fila.horario as Horario | null) ?? null;
    const cocina = entrega ? estadoCocina(entrega, horario) : null;
    return {
      reservas: conReservas
        ? { capacidad: fila.aforo!, ocupacion: await ocupacionDesde(placeId, hoy) }
        : null,
      productos: productos.map((p) => p.nombre),
      /* Solo lo lee la v2; calcularlo no consulta nada más. */
      v2: {
        categoriasProductos: productos.map((p) => p.categoria),
        categoriasRecientes: categoriasRecientes(menu),
        moneda: monedaDelNegocio(entrega, fila.currencies),
        horaApertura: horaDeApertura(horario, hoy),
        motivoCierre: cocina && !cocina.abierta ? cocina.motivo : null,
      },
    };
  } catch {
    return { reservas: null, productos: [] };
  }
}

/**
 * Lo que se ve cuando falta el interruptor, la función o el permiso.
 *
 * No es un 404 a propósito: quien llega aquí desde el panel merece saber que
 * la dirección existe y que lo que falta es la activación, no que se equivocó
 * de enlace.
 */
function SinEstados() {
  return (
    <main className="estados-flow grid min-h-dvh place-items-center bg-estado-fondo px-4 py-10 text-estado-tinta">
      <div className="w-full max-w-[420px] rounded-2xl border border-estado-borde-control bg-estado-superficie-opaca p-6">
        <p className="font-lv-display text-[11px] font-bold uppercase tracking-[0.18em] text-estado-accion">
          Estados de WhatsApp
        </p>
        <h1 className="mt-2 font-lv-display text-[24px] font-extrabold leading-tight tracking-[-0.03em]">
          Todavía no está activo
        </h1>
        <p className="mt-3 text-[14px] leading-relaxed text-estado-tinta-suave">
          Este negocio no tiene el servicio activado, o tu cuenta no tiene
          permiso para crear sus estados. Si crees que es un error, revisa la
          activación en el panel del negocio o pídeselo a quien lo administre.
        </p>
        <Link
          href="/business"
          className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-full border border-estado-borde-control bg-estado-superficie-opaca px-4 font-lv-display text-[14px] font-semibold text-estado-tinta transition-colors hover:border-estado-accion hover:bg-estado-fondo focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-estado-accion focus-visible:ring-offset-2 focus-visible:ring-offset-estado-fondo"
        >
          <ArrowLeft size={16} aria-hidden />
          Volver al panel
        </Link>
      </div>
    </main>
  );
}
