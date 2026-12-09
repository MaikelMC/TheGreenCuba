"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { nombreArchivoEstado } from "@/components/estados/compartir";
import { PantallaEstilos } from "@/components/estados/pantalla-estilos";
import { PantallaFrase } from "@/components/estados/pantalla-frase";
import { PantallaListo } from "@/components/estados/pantalla-listo";
import {
  FRASE_POR_DEFECTO,
  FRASES_ESTADO,
  type EstiloEstado,
  type FraseEstado,
  type PlantillaEstado,
} from "@/lib/estados/frases";
import { limpiarFrase, palabraClaveDe } from "@/lib/estados/validar";
import { diaLargoCuba } from "@/lib/estados/dia";
import {
  proximoDiaConCupo,
  type CupoReservas,
} from "@/lib/estados/datos-negocio";
import type { PosterBrand, PosterContenido } from "@/lib/poster-engine";

type Paso = "frase" | "estilo" | "listo";

interface PngListo {
  blob: Blob;
  /** Object URL del mismo blob, para la miniatura de la pantalla 3. */
  url: string;
}

/**
 * El borrador del estado y las dos primeras pantallas del flujo.
 *
 * Todo lo que el dueño escribe vive aquí —frase, día, horas, estilo y el
 * interruptor del QR— para que volver del paso 2 al 1 no borre nada. El
 * servidor solo resuelve lo que no cambia: el negocio, el tope de la semana y
 * la frase con la que se abre el flujo.
 *
 * «Crear estado» genera el PNG del canvas real, lo guarda en el servidor y abre
 * la pantalla 3. El alta es la que descuenta la plaza de la semana: la vista
 * previa no cuenta, y si el servidor rechaza el alta no se avanza ni se pierde
 * la imagen que el dueño ya tenía delante.
 */
export function EstadosCliente({
  negocio,
  placeId,
  fraseInicial,
  hoy,
  tope,
  usadas,
  reservas,
  productos,
}: {
  negocio: PosterBrand;
  /** Negocio de la sesión; el servidor lo vuelve a comprobar en el alta. */
  placeId: string;
  fraseInicial: FraseEstado;
  /** «YYYY-MM-DD» del día de Cuba, resuelto en el servidor. */
  hoy: string;
  tope: number | null;
  usadas: number;
  /** Cupo de Reservas, si el negocio lo tiene. Solo propone el día. */
  reservas: CupoReservas | null;
  /** Productos disponibles de la carta, para «Hoy hay». */
  productos: readonly string[];
}) {
  const inicial = fraseInicial ?? FRASE_POR_DEFECTO;

  const [paso, setPaso] = useState<Paso>("frase");
  const [texto, setTexto] = useState(inicial.texto);
  const [plantilla, setPlantilla] = useState<PlantillaEstado>(inicial.plantilla);
  const [elegida, setElegida] = useState<string | null>(inicial.id);
  const [estilo, setEstilo] = useState<EstiloEstado>(() =>
    inicial.estilo === "marca" && !negocio.colorMarca ? "verde" : inicial.estilo,
  );
  const [conQr, setConQr] = useState(true);
  /* Con Reservas se propone el primer día con cupo; sin él, hoy. Cambiar el día
     no toca las horas: se conservan para no perder lo ya escrito. */
  const [dia, setDia] = useState(() =>
    reservas ? (proximoDiaConCupo(reservas, hoy) ?? hoy) : hoy,
  );
  const [horas, setHoras] = useState<string[]>([]);
  const [creando, setCreando] = useState(false);
  const [png, setPng] = useState<PngListo | null>(null);
  /* El uso que enseña la chapita. Arranca con el del servidor y sube al
     confirmar; la próxima carga lo vuelve a leer de la base. */
  const [usadasActuales, setUsadasActuales] = useState(usadas);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  /* Un solo sitio libera la URL del blob: cuando la imagen se reemplaza o el
     dueño pulsa «Crear otro», el efecto anterior limpia la suya. */
  useEffect(() => {
    if (!png) return;
    const url = png.url;
    return () => URL.revokeObjectURL(url);
  }, [png]);

  const contenido: PosterContenido = useMemo(() => {
    /* Las frases de siempre resaltan una palabra elegida —«Domicilio gratis
       hoy» resalta GRATIS, no la más larga—; al escribir a mano se calcula. */
    const preset = FRASES_ESTADO.find((f) => f.id === elegida);
    return {
      frase: limpiarFrase(texto),
      palabraClave: preset?.palabraClave ?? palabraClaveDe(texto),
      dia: plantilla === "turnos" ? diaLargoCuba(dia) : undefined,
      horas: plantilla === "turnos" ? horas : undefined,
      productos: plantilla === "hoy_hay" ? productos : undefined,
    };
  }, [texto, elegida, plantilla, dia, horas, productos]);

  function elegirFrase(frase: FraseEstado) {
    setTexto(frase.texto);
    setPlantilla(frase.plantilla);
    setElegida(frase.id);
    setEstilo(
      frase.estilo === "marca" && !negocio.colorMarca ? "verde" : frase.estilo,
    );
  }

  function escribirFrase(valor: string) {
    setTexto(valor);
    /* El chip deja de estar elegido, pero la composición se mantiene: cambiar
       «Turnos disponibles» por «Turnos de mañana» no debe tirar las horas. */
    const preset = FRASES_ESTADO.find((f) => f.id === elegida) ?? null;
    if (!preset || valor !== preset.texto) setElegida(null);
  }

  async function crearEstado() {
    const canvas = canvasRef.current;
    if (!canvas || creando) return;

    setCreando(true);
    try {
      const blob = await new Promise<Blob | null>((resolver) =>
        canvas.toBlob(resolver, "image/png"),
      );
      if (!blob) {
        toast.error("No se pudo generar el PNG. Prueba a cambiar de estilo.");
        return;
      }

      const respuesta = await fetch("/api/business/estados", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          placeId,
          plantilla,
          estilo,
          frase: contenido.frase,
          palabraClave: contenido.palabraClave,
          origen: "panel",
          ...(plantilla === "turnos" ? { dia, horas } : {}),
        }),
      });

      if (!respuesta.ok) {
        const cuerpo = (await respuesta.json().catch(() => null)) as {
          error?: string;
        } | null;
        toast.error(cuerpo?.error ?? "No se pudo crear el estado.");
        return;
      }

      setUsadasActuales((total) => total + 1);
      setPng({ blob, url: URL.createObjectURL(blob) });
      setPaso("listo");
    } catch {
      toast.error("No hubo respuesta del servidor. Inténtalo de nuevo.");
    } finally {
      setCreando(false);
    }
  }

  function crearOtro() {
    setPng(null);
    setPaso("frase");
    setTexto(inicial.texto);
    setPlantilla(inicial.plantilla);
    setElegida(inicial.id);
    setEstilo(
      inicial.estilo === "marca" && !negocio.colorMarca ? "verde" : inicial.estilo,
    );
    setConQr(true);
    setHoras([]);
  }

  if (paso === "listo" && png) {
    return (
      <PantallaListo
        blob={png.blob}
        urlMiniatura={png.url}
        nombreArchivo={nombreArchivoEstado(negocio.nombre)}
        descripcion={contenido.frase}
        restantes={
          tope === null ? null : Math.max(0, tope - usadasActuales)
        }
        onOtro={crearOtro}
      />
    );
  }

  if (paso === "estilo") {
    return (
      <PantallaEstilos
        negocio={negocio}
        contenido={contenido}
        plantilla={plantilla}
        estilo={estilo}
        conQr={conQr}
        onEstilo={setEstilo}
        onConQr={setConQr}
        marcaAgua={tope !== null}
        canvasRef={canvasRef}
        creando={creando}
        onCrear={crearEstado}
        onVolver={() => setPaso("frase")}
      />
    );
  }

  return (
    <PantallaFrase
      texto={texto}
      plantilla={plantilla}
      fraseElegida={elegida}
      dia={dia}
      hoy={hoy}
      reservas={reservas}
      horas={horas}
      usadas={usadasActuales}
      tope={tope}
      onTexto={escribirFrase}
      onFrase={elegirFrase}
      onHoras={setHoras}
      onDia={setDia}
      placeId={placeId}
      onIdea={(idea) => {
        setTexto(idea);
        setPlantilla("libre");
        setElegida(null);
      }}
      onSiguiente={() => setPaso("estilo")}
    />
  );
}
