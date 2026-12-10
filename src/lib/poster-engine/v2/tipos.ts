import type { EstiloEstado } from "@/lib/estados/frases";
import type { ContextoPlantilla } from "../tipos";
import type { MarcoV2 } from "./marco";

/** Lo que recibe una plantilla v2. Dibuja en px CSS, con el `scale` ya puesto. */
export interface ContextoV2 extends ContextoPlantilla {
  /**
   * El estilo es el de la referencia de la plantilla: entonces cada color es el
   * hex exacto del HTML, aunque el token del estilo diga otro.
   */
  defecto: boolean;
}

export interface PlantillaV2 {
  /** Estilo con el que está pintada la referencia. */
  estilo: EstiloEstado;
  dibujar: (c: ContextoV2) => MarcoV2;
}
