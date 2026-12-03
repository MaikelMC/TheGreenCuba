import { eq } from "drizzle-orm";
import { guardarCatalogo } from "@/lib/catalogo-guardado-server";
import { cambiosDeCatalogo } from "@/lib/catalogo-cambios";
import {
  ESQUEMA_CATALOGO,
  normalizarCatalogo,
} from "@/lib/catalogo-normalizar";
import { alertasCatalogo, precioPackPorSeparado } from "@/lib/catalogo-reglas";
import { db } from "@/lib/db";
import { catalogoPlanes, CATALOGO_ID } from "@/lib/db/schema/catalogo_planes";
import { PACKS_ORDER, type Catalogo, type Funcion } from "@/lib/plans";

/**
 * Deja el catálogo guardado sin lo que aún no existe.
 *
 * El catálogo de producción venía de antes de que las piezas dejaran de vender
 * «Próximamente»: Publicidad Max y Pro incluían los eventos, y Facebook y
 * Facebook ×3, los flyers. Los packs por categoría heredaban los flyers del
 * módulo de Facebook. Además, Publicidad Max (6 USD) y Pro (10 USD) costaban más
 * que sus módulos sueltos.
 *
 * Qué hace:
 *
 * - quita `eventos` de Publicidad Max y de Pro, y `flyers` de los dos Facebook;
 * - devuelve Publicidad Max a 4 USD —su precio de fábrica, un 20 % menos que los
 *   5 USD de sus módulos— y deja Pro en 9 USD, que es lo que cuesta su
 *   combinación (9,5) menos medio dólar: más caro que suelto no se sostiene;
 * - guarda por `guardarCatalogo`, así que queda versión con la lista de cambios
 *   y entrada en el registro, y se puede restaurar desde el panel.
 *
 * Uso:
 *   npx tsx --env-file-if-exists=.env scripts/corregir-catalogo-planes.ts
 *   npx tsx --env-file-if-exists=.env scripts/corregir-catalogo-planes.ts --apply
 *
 * Sin `--apply` solo enseña lo que haría.
 */

const aplicar = process.argv.includes("--apply");

/** Las funciones en «Próximamente» que no pueden seguir en una pieza de pago. */
const SOBRAN: Partial<Record<"packs" | "modulos", Record<string, Funcion[]>>> =
  {
    packs: { publicidad_max: ["eventos"], pro: ["eventos"] },
    modulos: { facebook: ["flyers"], facebook_3: ["flyers"] },
  };

/** Los precios que se corrigen, en USD/mes. */
const PRECIOS: Record<"publicidad_max" | "pro", number> = {
  publicidad_max: 4,
  pro: 9,
};

function corregido(cat: Catalogo): Catalogo {
  const packs = { ...cat.packs };
  for (const [clave, sobra] of Object.entries(SOBRAN.packs ?? {})) {
    const pack = packs[clave as keyof Catalogo["packs"]];
    packs[clave as keyof Catalogo["packs"]] = {
      ...pack,
      funciones: pack.funciones.filter((f) => !sobra.includes(f)),
    };
  }
  for (const clave of PACKS_ORDER) {
    const nuevo = PRECIOS[clave as keyof typeof PRECIOS];
    if (nuevo !== undefined) packs[clave] = { ...packs[clave], usd: nuevo };
  }

  const modulos = { ...cat.modulos };
  for (const [clave, sobra] of Object.entries(SOBRAN.modulos ?? {})) {
    const modulo = modulos[clave as keyof Catalogo["modulos"]];
    modulos[clave as keyof Catalogo["modulos"]] = {
      ...modulo,
      funciones: modulo.funciones.filter((f) => !sobra.includes(f)),
    };
  }

  return { ...cat, packs, modulos };
}

function ensenar(titulo: string, cat: Catalogo): void {
  console.log(`\n${titulo}`);
  for (const clave of PACKS_ORDER) {
    const sep = precioPackPorSeparado(clave, cat);
    console.log(
      `  ${cat.packs[clave].nombre}: ${cat.packs[clave].usd} USD · separado ${sep.usd} USD`,
    );
  }
  const alertas = alertasCatalogo(cat);
  console.log(`  alertas: ${alertas.length}`);
  for (const a of alertas) {
    console.log(
      `   · [${a.gravedad}] ${a.pieza.tipo} ${a.pieza.clave}: ${a.mensaje}`,
    );
  }
}

async function main(): Promise<void> {
  const [fila] = await db
    .select({
      datos: catalogoPlanes.datos,
      updatedAt: catalogoPlanes.updatedAt,
    })
    .from(catalogoPlanes)
    .where(eq(catalogoPlanes.id, CATALOGO_ID))
    .limit(1);

  if (!fila) {
    console.log("No hay catálogo guardado: nada que corregir.");
    return;
  }

  const antes = normalizarCatalogo(fila.datos);
  const despues = corregido(antes);
  const cambios = cambiosDeCatalogo(antes, despues);

  ensenar("ANTES", antes);
  ensenar("DESPUÉS", despues);

  console.log(`\nCambios: ${cambios.length}`);
  for (const c of cambios) console.log(`  · ${c}`);

  if (!aplicar) {
    console.log("\nSin --apply no se escribe nada.");
    return;
  }
  if (cambios.length === 0) {
    console.log("\nEl catálogo ya estaba corregido.");
    return;
  }

  await guardarCatalogo({ catalogo: despues, esperada: fila.updatedAt });
  console.log(
    `\nGuardado como esquema ${ESQUEMA_CATALOGO}. Queda en el historial.`,
  );
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("[corregir-catalogo] falló:", error);
    process.exit(1);
  });
