import { conAlfa } from "../estilos";
import { partirFrase } from "../texto";
import { apoyoDe } from "../plantillas/comun";
import type { EstiloPoster } from "../tipos";
import {
  ANCHO,
  TINTA_TARJETA,
  ajustar,
  caja,
  girar,
  medir,
  primeroVisible,
  rellenar,
  rutaCirculo,
  rutaRrect,
  sinSombra,
  sombra,
  texto,
  tintaSobreBlanco,
  trazar,
  viewBox,
} from "./dibujo";
import { apilar, zonaCentral, type MarcoV2 } from "./marco";
import type { ContextoV2, PlantillaV2 } from "./tipos";

/**
 * «Cerrado hoy» (`docs/estados-v2/referencia/6-cerrado-hoy.html`): el toldo,
 * el cartel colgado de un clavo y la tarjeta con la hora de vuelta.
 *
 * El toldo ocupa los 82 px de arriba, así que la cabecera baja a 92.
 */

const CABECERA_Y = 92;
const CX = ANCHO / 2;

function colores(estilo: EstiloPoster, defecto: boolean) {
  if (defecto) {
    return {
      barra: "#44403C",
      franja: "#DC2626",
      clavo: "#78716C",
      clavoSombra: "#57534E",
      cuerda: "#78716C",
      sombraCartel: "rgba(127,29,29,.28)",
      sombraTarjeta: "rgba(41,37,36,.1)",
      sol: "#F59E0B",
      horizonte: "#292524",
      tinta: "#292524",
      suaveTarjeta: "#57534E",
      suave: "#57534E",
    };
  }
  const tinta = tintaSobreBlanco(estilo);
  return {
    barra: conAlfa(estilo.texto, 0.85),
    /* Con «Cielo» el resalte es blanco: las franjas blancas y las de resalte
       serían una sola. Entonces van en el texto del resalte. */
    franja: primeroVisible("#FFFFFF", [estilo.resalte, estilo.textoResalte], estilo.resalte),
    clavo: conAlfa(estilo.texto, 0.55),
    clavoSombra: conAlfa(estilo.texto, 0.75),
    cuerda: conAlfa(estilo.texto, 0.55),
    sombraCartel: "rgba(0,0,0,.25)",
    sombraTarjeta: "rgba(0,0,0,.1)",
    sol: primeroVisible("#FFFFFF", [estilo.acento2, estilo.resalte], conAlfa(TINTA_TARJETA, 0.35)),
    horizonte: tinta,
    tinta,
    suaveTarjeta: conAlfa(tinta, 0.75),
    suave: conAlfa(estilo.texto, 0.75),
  };
}

function dibujar({ ctx, contenido, estilo, defecto }: ContextoV2): MarcoV2 {
  const c = colores(estilo, defecto);

  /* ── Toldo ── */
  rellenar(ctx, "M0 0h360v14H0z", c.barra);
  for (let i = 0; i < 9; i += 1) {
    rellenar(
      ctx,
      `M${i * 40} 14h40v46a20 20 0 0 1-40 0z`,
      i % 2 === 0 ? c.franja : "#FFFFFF",
    );
  }
  trazar(ctx, "M0 14h360", { color: "rgba(0,0,0,.15)", ancho: 2 });

  /* ── Textos ── */
  const { principal, secundaria } = partirFrase(contenido.frase);
  const palabra = (principal || "Cerrado").toUpperCase();
  const resto = secundaria || "hoy";
  const cuando = apoyoDe(contenido, 0, "Volvemos mañana");
  /* Sin dato, la de ejemplo; vacía a propósito, no sale. */
  const hora = (contenido.horaVuelta ?? "9:00 am").trim();
  const cierre = apoyoDe(contenido, 1, "Gracias por entender");

  const lo = { tam: 11, peso: 800, ls: 3 } as const;
  const grande = ajustar(ctx, palabra, { tam: 46, peso: 900, ls: -1 }, ANCHO - 56 - 56);
  const cartelAncho = Math.max(medir(ctx, "LO SENTIMOS", lo), medir(ctx, palabra, grande)) + 48 + 8;
  const cartelAlto = 8 + 14 + 12 + caja(lo.tam).alto + grande.tam * 1.05;
  const grupoAlto = 14 + 44 + (cartelAlto - 6);

  const hoy = ajustar(ctx, resto, { tam: 42, peso: 900, ls: -1.5 }, ANCHO - 56);
  const letraCuando = ajustar(ctx, cuando, { tam: 13, peso: 700 }, 210);
  const letraHora = ajustar(ctx, hora, { tam: 26, peso: 900, ls: -0.5 }, 210);
  const columnaAncho = Math.max(
    cuando ? medir(ctx, cuando, letraCuando) : 0,
    hora ? medir(ctx, hora, letraHora) : 0,
  );
  const columnaAlto =
    (cuando ? caja(letraCuando.tam).alto : 0) + (hora ? caja(letraHora.tam).alto : 0);
  const tarjetaAncho = 18 + 44 + 14 + columnaAncho + 18;
  const tarjetaAlto = Math.max(34, columnaAlto) + 24;
  const letraCierre = ajustar(ctx, cierre, { tam: 15, peso: 600 }, ANCHO - 56);

  const [yGrupo = 0, yHoy = 0, yTarjeta = 0, yCierre = 0] = apilar(
    [
      { alto: grupoAlto },
      { alto: caja(hoy.tam).alto, mt: 4 },
      { alto: tarjetaAlto, mt: 12 },
      ...(cierre ? [{ alto: caja(letraCierre.tam).alto, mt: 4 }] : []),
    ],
    { gap: 8, zona: zonaCentral(CABECERA_Y), modo: "centro" },
  );

  /* ── Cartel colgado, en su pose de reposo: −2° con el eje en el clavo ── */
  ctx.save();
  girar(ctx, -2, CX, yGrupo);

  const clavo = rutaCirculo(CX, yGrupo + 7, 7);
  rellenar(ctx, clavo, c.clavo);
  /* `inset 0 -3px 0`: la media luna oscura de abajo. */
  ctx.save();
  ctx.clip(clavo);
  const media = rutaCirculo(CX, yGrupo + 7, 7);
  media.addPath(rutaCirculo(CX, yGrupo + 4, 7));
  ctx.fillStyle = c.clavoSombra;
  ctx.fill(media, "evenodd");
  ctx.restore();

  ctx.save();
  viewBox(ctx, CX - 95, yGrupo + 10, 1);
  trazar(ctx, "M95 2L22 46M95 2l73 44", { color: c.cuerda, ancho: 2.5 });
  ctx.restore();

  const cx = CX - cartelAncho / 2;
  const cy = yGrupo + 52;
  ctx.save();
  sombra(ctx, c.sombraCartel, 30, 16, -2);
  rellenar(ctx, rutaRrect(cx, cy, cartelAncho, cartelAlto, 18), "#FFFFFF");
  ctx.restore();
  rellenar(ctx, rutaRrect(cx + 4, cy + 4, cartelAncho - 8, cartelAlto - 8, 14), estilo.resalte);
  const anillo = rutaRrect(cx + 4, cy + 4, cartelAncho - 8, cartelAlto - 8, 14);
  anillo.addPath(rutaRrect(cx + 6, cy + 6, cartelAncho - 12, cartelAlto - 12, 12));
  ctx.fillStyle = "rgba(255,255,255,.25)";
  ctx.fill(anillo, "evenodd");

  ctx.save();
  ctx.globalAlpha = 0.9;
  texto(ctx, "LO SENTIMOS", CX, cy + 18 + caja(lo.tam).base, lo, estilo.textoResalte, "center");
  ctx.restore();
  texto(
    ctx,
    palabra,
    CX,
    cy + 18 + caja(lo.tam).alto + caja(grande.tam, 1.05).base,
    grande,
    estilo.textoResalte,
    "center",
  );
  ctx.restore();

  /* ── «hoy» ── */
  texto(ctx, resto, CX, yHoy + caja(hoy.tam).base, hoy, estilo.texto, "center");

  /* ── Tarjeta de vuelta ── */
  const tx = CX - tarjetaAncho / 2;
  ctx.save();
  sombra(ctx, c.sombraTarjeta, 26, 12);
  rellenar(ctx, rutaRrect(tx, yTarjeta, tarjetaAncho, tarjetaAlto, 20), "#FFFFFF");
  sinSombra(ctx);

  ctx.save();
  viewBox(ctx, tx + 18, yTarjeta + (tarjetaAlto - 34) / 2, 1);
  rellenar(ctx, rutaCirculo(22, 24, 10), c.sol);
  trazar(ctx, "M22 4v5M8 10l3.5 3.5M36 10l-3.5 3.5M2 24h5M37 24h5", {
    color: c.sol,
    ancho: 2.4,
    cap: "round",
  });
  rellenar(ctx, "M0 24h44v10H0z", "#FFFFFF");
  trazar(ctx, "M2 25h40", { color: c.horizonte, ancho: 2.4, cap: "round" });
  ctx.restore();

  const colX = tx + 18 + 44 + 14;
  let colY = yTarjeta + (tarjetaAlto - columnaAlto) / 2;
  if (cuando) {
    texto(ctx, cuando, colX, colY + caja(letraCuando.tam).base, letraCuando, c.suaveTarjeta);
    colY += caja(letraCuando.tam).alto;
  }
  if (hora) texto(ctx, hora, colX, colY + caja(letraHora.tam).base, letraHora, c.tinta);
  ctx.restore();

  if (cierre) {
    texto(ctx, cierre, CX, yCierre + caja(letraCierre.tam).base, letraCierre, c.suave, "center");
  }

  return { cabeceraY: CABECERA_Y, buscanos: c.suave };
}

export const cerradoV2: PlantillaV2 = { estilo: "aviso", dibujar };
