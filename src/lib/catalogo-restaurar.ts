import type { Catalogo } from "@/lib/plans";

/**
 * Restaurar una versión del catálogo, sin base de datos: se apoya en un almacén
 * que lee la versión y guarda el catálogo. La aplicación le pasa el de verdad
 * (`catalogo-guardado-server`); las pruebas, uno en memoria.
 */

/** Lo que dice el servidor cuando otro administrador guardó mientras tanto. */
export class ConflictoDeVersion extends Error {
  constructor() {
    super(
      "Otro administrador guardó el catálogo mientras lo editabas. No se guardó nada: recarga la página y repite tus cambios.",
    );
  }
}

export interface ResultadoGuardado {
  /** La versión del catálogo guardado (su `updated_at`, en ISO). */
  version: string;
  versionId: string;
  cambios: string[];
}

/** De dónde lee y dónde escribe la restauración. */
export interface AlmacenRestauracion {
  catalogoDeVersion: (id: string) => Promise<Catalogo | null>;
  guardarCatalogo: (opciones: {
    catalogo: Catalogo;
    esperada: Date | null;
    restauraDe?: string | null;
  }) => Promise<ResultadoGuardado>;
}

/**
 * Restaura una versión: no borra nada, guarda su catálogo como una versión
 * nueva (con `restauraDe`) y lo deja vigente.
 *
 * Devuelve `null` si el id no corresponde a ninguna versión, y no guarda nada.
 * Los conflictos de versión y los fallos del almacén suben tal cual: quien
 * llama decide qué responder.
 */
export async function restaurarCatalogo(
  id: string,
  esperada: Date | null,
  almacen: AlmacenRestauracion,
): Promise<ResultadoGuardado | null> {
  const catalogo = await almacen.catalogoDeVersion(id);
  if (!catalogo) return null;
  return almacen.guardarCatalogo({ catalogo, esperada, restauraDe: id });
}
