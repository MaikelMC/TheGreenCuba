import type { EstiloEstado, PlantillaEstado } from "@/lib/estados/frases";

/** Medidas del PNG final. El mockup está a 360 × 640: todo esto es ×3. */
export const POSTER_ANCHO = 1080;
export const POSTER_ALTO = 1920;

/** La marca del negocio tal como entra en el póster. */
export interface PosterBrand {
  nombre: string;
  /** Logo guardado (se pinta desde un endpoint propio, no desde el bucket). */
  logoUrl?: string | null;
  /** Un solo hex: `places.color_marca`. `null` = sin estilo «Tu marca». */
  colorMarca?: string | null;
  /** URL de la ficha, ya resuelta a `/<provincia>/<slug>`. Es lo que va en el QR. */
  fichaUrl: string;
}

/** Lo que la plantilla pinta además de la frase. Todo opcional. */
export interface PosterContenido {
  frase: string;
  /** Palabra que va en la etiqueta de resalte. Si falta, se calcula. */
  palabraClave?: string;
  subtitulo?: string;
  /** Chips opcionales: «Entrega a domicilio», «Pago rápido»… */
  etiquetas?: readonly string[];
  /** «Turnos»: día ya formateado («SÁBADO 10 DE OCTUBRE»). */
  dia?: string;
  /** «Turnos»: horas `HH:MM`, ya ordenadas y sin repetir. */
  horas?: readonly string[];
  /**
   * «Turnos» con más de un día: cada uno con su día ya formateado y sus horas.
   * Con un solo día va vacío y mandan `dia` y `horas`.
   */
  dias?: readonly { dia: string; horas: readonly string[] }[];
  /** «Hoy hay»: hasta 4 nombres de producto. */
  productos?: readonly string[];
  /**
   * Líneas de apoyo editadas por el dueño. Si falta, la plantilla pinta las
   * suyas (`APOYO_POR_PLANTILLA`); una línea vacía no se pinta.
   */
  apoyo?: readonly string[];
  /** «Cerrado»: hora a la que vuelven («9:00 am»). */
  horaVuelta?: string;

  /* ── Solo v2 ── */
  /** «Remesas»: de 0 a 3 países de origen. */
  paises?: readonly string[];
  /** «Remesas»: de 1 a 4 monedas (`USD`, `EUR`, `USDT`, `CUP`, `MLC`). */
  monedas?: readonly string[];
  /** «Hoy hay»: la categoría de cada producto, en el mismo orden. */
  categoriasProductos?: readonly (string | null)[];
  /** «Turnos»: la etiqueta «Cupos limitados». */
  cuposLimitados?: boolean;
  /** «Domicilio»: «solo hoy», «este fin de semana»… */
  cuando?: string;
  /** «Domicilio»: la moneda del sello «ENVÍO 0 …». */
  moneda?: string;
}

export interface PosterOpciones {
  /** Pinta el QR de la ficha. Por defecto, sí. */
  qr?: boolean;
  /** Pinta «Hecho con La Verde». Por defecto, sí. */
  marcaAgua?: boolean;
}

/** Imágenes ya cargadas. El motor no sale a la red: se las pasa quien llama. */
export interface PosterAssets {
  logo?: CanvasImageSource | null;
  qr?: CanvasImageSource | null;
}

export interface PosterInput {
  plantilla: PlantillaEstado;
  estilo: EstiloEstado;
  brand: PosterBrand;
  contenido: PosterContenido;
  opciones?: PosterOpciones;
  assets?: PosterAssets;
  /**
   * Composición v2 (`places.estados_plantillas_v2`). Sin ella, el póster sale
   * exactamente como en la v1: la v1 no se toca hasta retirarla.
   */
  v2?: boolean;
}

/** Paleta resuelta de un estilo, con los contrastes ya comprobados. */
export interface EstiloPoster {
  fondo: string;
  texto: string;
  resalte: string;
  textoResalte: string;
  etiquetaFondo: string;
  etiquetaTexto: string;
  /** Color secundario de los adornos. Solo lo usan las plantillas v2. */
  acento2: string;
}

/** Lo que recibe cada plantilla. */
export interface ContextoPlantilla {
  ctx: CanvasRenderingContext2D;
  brand: PosterBrand;
  contenido: PosterContenido;
  estilo: EstiloPoster;
  assets: PosterAssets;
}

export type DibujarPlantilla = (contexto: ContextoPlantilla) => void;
