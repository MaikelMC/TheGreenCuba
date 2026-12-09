/**
 * El QR real de la ficha, de SVG a bitmap.
 *
 * `react-qr-code` pinta un SVG y el proyecto ya lo usa para el sticker del
 * menú. Para el póster no hace falta otra librería: se serializa ese mismo SVG
 * y se carga como imagen, que es lo que hace `menu-link-card.tsx` al exportar.
 *
 * El SVG tiene que venir de un `<QRCode>` ya montado (aunque sea fuera de
 * pantalla). Se clona y se le fija el tamaño: el original mide lo que mida el
 * layout y aquí se necesita un cuadrado nítido.
 */

function cargarImagen(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const imagen = new Image();
    imagen.decoding = "async";
    imagen.onload = () => resolve(imagen);
    imagen.onerror = () => resolve(null);
    imagen.src = url;
  });
}

/** El SVG del QR como imagen cuadrada lista para `drawImage`. */
export async function qrDesdeSvg(
  svg: SVGSVGElement,
  lado = 512,
): Promise<HTMLImageElement | null> {
  if (typeof XMLSerializer === "undefined" || typeof Blob === "undefined") {
    return null;
  }

  const copia = svg.cloneNode(true) as SVGSVGElement;
  copia.setAttribute("width", String(lado));
  copia.setAttribute("height", String(lado));
  copia.setAttribute("xmlns", "http://www.w3.org/2000/svg");

  const xml = new XMLSerializer().serializeToString(copia);
  const url = URL.createObjectURL(
    new Blob([xml], { type: "image/svg+xml;charset=utf-8" }),
  );

  try {
    return await cargarImagen(url);
  } finally {
    URL.revokeObjectURL(url);
  }
}
