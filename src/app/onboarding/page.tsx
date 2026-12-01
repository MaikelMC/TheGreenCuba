"use client";

import { useState, useCallback, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { TERMS_VERSION } from "@/lib/legal";
import { OnboardingShell } from "@/components/onboarding/onboarding-shell";
import { WelcomeSplash } from "@/components/onboarding/welcome-splash";
import { LocationScreen } from "@/components/onboarding/location-screen";
import { TypeChoice } from "@/components/onboarding/type-choice";
import { PreferenceChip } from "@/components/onboarding/preference-chip";
import { CurrencyToggle } from "@/components/onboarding/currency-toggle";
import { StepBar, StepDots } from "@/components/onboarding/step-indicator";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { PreferencesScreen } from "@/components/onboarding/preferences-screen";
import {
  BusinessForm,
  wizardSections,
} from "@/components/profile/business-view";
import { PlacesProvider } from "@/providers/places-provider";
import { MODULOS, PACKS_ORDER, type ClaveModulo, type Pack } from "@/lib/plans";
import { pareceSlugCategoria } from "@/lib/constructor-modulos";
import { cn } from "@/lib/utils";
import {
  readUserPreferences,
  writeUserPreferences,
  mergeRemoteUserPreferences,
  locationLabel,
  DEFAULT_USER_PREFERENCES,
} from "@/lib/user-preferences-store";
import {
  getCurrentPosition,
  detectNearestProvince,
  GEO_ERROR_MESSAGES,
} from "@/lib/map/geolocation";
import { identifyUser, trackOnboardingCompleted } from "@/lib/analytics";
import { fetchMe, refreshSession } from "@/lib/session-client";

const INTEREST_NAMES: Record<string, string> = {
  cafes: "Cafeterías",
  restaurantes: "Restaurantes",
  discotecas: "Discotecas",
  mercados: "Mercados",
  bares: "Bares & Noche",
  playas: "Playas",
  cultura: "Cultura & Arte",
  fitness: "Deporte & Fitness",
};

const MOOD_NAMES: Record<string, string> = {
  tranquilo: "Tranquilo",
  fiesta: "Fiesta & Rumba",
  romantico: "Romántico",
  familiar: "Familiar",
  cultural: "Cultural",
  aventura: "Aventura",
  trabajo: "Trabajo & Estudio",
  salud: "Salud & Bienestar",
};

const CURRENCY_NAMES: Record<string, string> = {
  mlc: "USD Clásica",
  cup: "Pesos en efectivo",
  usd: "Dólares en efectivo",
  eur: "Euros",
  transfer: "Transferencia en pesos",
};

const categories = [
  {
    value: "cafes",
    label: "Cafeterías",
    icon: (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
        className="size-[18px]"
      >
        <path d="M18 8h1a4 4 0 0 1 0 8h-1M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z" />
        <path d="M6 1v3M10 1v3M14 1v3" />
      </svg>
    ),
  },
  {
    value: "restaurantes",
    label: "Restaurantes",
    icon: (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
        className="size-[18px]"
      >
        <path d="M12 2a4 4 0 0 0-4 4v2a4 4 0 0 0 8 0V6a4 4 0 0 0-4-4z" />
        <path d="M6 14h12M12 14v8" />
      </svg>
    ),
  },
  {
    value: "discotecas",
    label: "Discotecas",
    icon: (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
        className="size-[18px]"
      >
        <circle cx="8" cy="18" r="4" />
        <circle cx="18" cy="16" r="4" />
        <path d="M12 18V2l8 2v12" />
        <path d="M12 6l8 2" />
      </svg>
    ),
  },
  {
    value: "mercados",
    label: "Mercados",
    icon: (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
        className="size-[18px]"
      >
        <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
        <path d="M3 6h18" />
        <path d="M16 10a4 4 0 0 1-8 0" />
      </svg>
    ),
  },
  {
    value: "bares",
    label: "Bares & Noche",
    icon: (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
        className="size-[18px]"
      >
        <path d="M8 2v4l-2 8h12l-2-8V2" />
        <path d="M8 14v6a2 2 0 0 0 2 2h4a2 2 0 0 0 2-2v-6" />
        <path d="M2 8h20" />
      </svg>
    ),
  },
  {
    value: "playas",
    label: "Playas",
    icon: (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
        className="size-[18px]"
      >
        <circle cx="12" cy="12" r="10" />
        <path d="M8 12c0-4 4-8 4-8s4 4 4 8-4 8-4 8-4-4-4-8z" />
        <path d="M3.5 7.5c2.5 1 5.5 1 8.5 0s6-1 8.5 0" />
        <path d="M3.5 16.5c2.5-1 5.5-1 8.5 0s6 1 8.5 0" />
      </svg>
    ),
  },
  {
    value: "cultura",
    label: "Cultura & Arte",
    icon: (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
        className="size-[18px]"
      >
        <rect x="3" y="3" width="18" height="18" rx="2" />
        <path d="M3 9h18" />
        <path d="M9 21V9" />
      </svg>
    ),
  },
  {
    value: "fitness",
    label: "Deporte & Fitness",
    icon: (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
        className="size-[18px]"
      >
        <path d="M6.5 6.5l11 11M6.5 17.5l11-11" />
        <path d="M14.5 4.5l5 5M4.5 14.5l5 5" />
        <path d="M9.5 2.5l12 12M2.5 9.5l12 12" />
      </svg>
    ),
  },
];

const moodOptions = [
  {
    value: "tranquilo",
    label: "Tranquilo",
    icon: (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
        className="size-[18px]"
      >
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
      </svg>
    ),
  },
  {
    value: "fiesta",
    label: "Fiesta & Rumba",
    icon: (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
        className="size-[18px]"
      >
        <circle cx="12" cy="8" r="5" />
        <path d="M12 13v9" />
        <path d="M8 22h8" />
      </svg>
    ),
  },
  {
    value: "romantico",
    label: "Romántico",
    icon: (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
        className="size-[18px]"
      >
        <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
      </svg>
    ),
  },
  {
    value: "familiar",
    label: "Familiar",
    icon: (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
        className="size-[18px]"
      >
        <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
        <path d="M16 3.13a4 4 0 0 1 0 7.75" />
      </svg>
    ),
  },
  {
    value: "cultural",
    label: "Cultural",
    icon: (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
        className="size-[18px]"
      >
        <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
        <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
      </svg>
    ),
  },
  {
    value: "aventura",
    label: "Aventura",
    icon: (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
        className="size-[18px]"
      >
        <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" />
        <path d="M4 22v-7" />
      </svg>
    ),
  },
  {
    value: "trabajo",
    label: "Trabajo & Estudio",
    icon: (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
        className="size-[18px]"
      >
        <rect x="2" y="7" width="20" height="14" rx="2" />
        <path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2" />
      </svg>
    ),
  },
  {
    value: "salud",
    label: "Salud & Bienestar",
    icon: (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
        className="size-[18px]"
      >
        <path d="M9 12h6M12 9v6" />
        <rect x="2" y="4" width="20" height="16" rx="2" />
      </svg>
    ),
  },
] as const;

/* Agrupadas por moneda y con el código real. Antes dos filas decían «USD» sin
   distinguirse y la transferencia salía como «TRANSFER», en inglés. Los
   `value` no cambian: son los que ya hay guardados. */
const currencyOptions = [
  { value: "cup", code: "CUP", name: "Pesos en efectivo" },
  { value: "transfer", code: "CUP", name: "Transferencia en pesos" },
  { value: "usd", code: "USD", name: "Dólares en efectivo" },
  { value: "mlc", code: "USD", name: "USD Clásica (tarjeta)" },
  { value: "eur", code: "EUR", name: "Euros" },
];

const TOTAL_STEPS = 4;

/* Fila de arriba de los dos caminos: progreso + salida. Sustituye a la barra de
   estado falsa («9:41») del prototipo, que en un móvil real se pintaba debajo
   de la de verdad; el hueco superior ahora lo da el safe area. */
const STEP_HEADER =
  "flex flex-shrink-0 items-center pr-2 pt-[max(8px,env(safe-area-inset-top))]";
const SKIP_BUTTON =
  "min-h-11 shrink-0 rounded-full px-3 font-lv-display text-small font-medium text-ink-soft/75 transition-colors duration-500 hover:text-verde-600";

export default function OnboardingPage() {
  const router = useRouter();
  /* Nombre y correo de la sesión. Antes se guardaban los de
     `DEFAULT_USER_PREFERENCES` —"Martín", "martin@email.com"—, que son valores
     de relleno del prototipo: el perfil acababa mostrando a otra persona. */
  const [identity, setIdentity] = useState<{
    name: string;
    email: string;
  } | null>(null);
  /* Se queda en `false` hasta saber si toca onboarding. El splash espera a
     esta marca para irse, y quien ya lo completó sale a `/home` sin ver nada
     del flujo. */
  const [ready, setReady] = useState(false);
  const [splashDone, setSplashDone] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [showPreferences, setShowPreferences] = useState(false);
  const [currentStep, setCurrentStep] = useState(0);
  const [animTick, setAnimTick] = useState(0);
  /* La bifurcación. `null` = todavía no eligió, y mientras lo sea se ve la
     pantalla de elección. No cuenta como paso: no lleva barra de progreso ni se
     vuelve a ella. */
  const [path, setPath] = useState<"user" | "business" | null>(null);
  /* El pack que se pulsó en la portada. Llega en `?plan=` y manda en dos
     sitios: salta la elección de camino —ya dijo que viene a registrar un
     negocio— y, al terminar el formulario, abre los planes con ese pack
     marcado para cobrarlo. */
  const [planElegido, setPlanElegido] = useState<Pack | null>(null);
  /* Los servicios sueltos que se marcaron en la portada. Mismo papel que el
     pack: saltan la elección de camino y, al terminar el alta, abren los planes
     con ellos ya señalados. */
  const [modulosElegidos, setModulosElegidos] = useState<ClaveModulo[]>([]);
  /* El pack de una categoría pedido en `/servicios` («Lo quiero»). Aquí solo
     se comprueba la forma: el panel lo valida y abre la solicitud de propuesta. */
  const [packCategoria, setPackCategoria] = useState<string | null>(null);
  /* El asistente de negocio. El 0 es la ciudad y del 1 al 6, las secciones del
     formulario, que van numeradas desde cero dentro de `BusinessForm`. */
  const [businessStep, setBusinessStep] = useState(0);
  /* `true` cuando el negocio ya se envió: el asistente enseña su confirmación y
     el armazón deja de pintar barra y pasos. */
  const [businessDone, setBusinessDone] = useState(false);
  /* Con pack o servicios elegidos en la portada, el asistente omite «Tu plan».
     La barra cuenta la ciudad más las secciones que de verdad se recorren:
     antes era un 7 escrito a mano para 5 secciones y nunca se llenaba. */
  const skipPlan =
    planElegido !== null || modulosElegidos.length > 0 || packCategoria !== null;
  const businessTotalSteps = 1 + wizardSections(skipPlan).length;

  const [location, setLocation] = useState("otra");
  const [userId, setUserId] = useState<string | null>(null);
  /* Google no pregunta el teléfono. Si la cuenta llega sin él, esta ventana
     bloquea el onboarding hasta que se escriba. */
  const [phonePrompt, setPhonePrompt] = useState(false);
  /* Quien crea la cuenta con «Iniciar sesión con Google» no pasó por la
     casilla de términos (el botón de entrar no la tiene). La misma ventana se
     la pide antes de empezar; la ruta de Google ya no inventa la aceptación. */
  const [faltanTerminos, setFaltanTerminos] = useState(false);
  const [aceptaTerminos, setAceptaTerminos] = useState(false);
  const [phoneInput, setPhoneInput] = useState("");
  const [phoneError, setPhoneError] = useState<string | null>(null);
  /* Qué control tiene la culpa del error, para marcar y describir solo ese.
     `null` es un fallo de red: no es de ningún campo. */
  const [phoneErrorEn, setPhoneErrorEn] = useState<"phone" | "terms" | null>(null);
  const [phoneSaving, setPhoneSaving] = useState(false);
  const [gpsDetected, setGpsDetected] = useState(false);
  const [detectedName, setDetectedName] = useState<string | null>(null);
  /* Vacíos: nada pre-marcado. Lo marcado de antemano se guardaba como elegido
     por el usuario si pulsaba «Saltar», y la IA recomendaba sobre gustos que
     nadie dijo. Con sesión, el efecto de carga los rellena con lo ya guardado. */
  const [interests, setInterests] = useState<Set<string>>(new Set());
  const [currencies, setCurrencies] = useState<Set<string>>(new Set());
  const [moods, setMoods] = useState<Set<string>>(new Set());

  function goToStep(step: number) {
    setCurrentStep(step);
    setAnimTick((t) => t + 1);
  }

  /* El onboarding es de una sola vez. Quien ya lo completó va derecho al Home:
     la marca se guarda por usuario en localStorage y la comprobación debe leer
     la sesión real antes de decidir si repetir el flujo. */
  useEffect(() => {
    let alive = true;

    fetchMe<{
      authenticated: boolean;
      user: {
        id?: string;
        name: string;
        email: string;
        phone?: string | null;
        termsVersion?: string | null;
        locationCity?: string | null;
        onboardingCompleted?: boolean;
        preferences?: {
          interests?: string[];
          moods?: string[];
          currencies?: string[];
        } | null;
      } | null;
    }>()
      .then((data) => {
        if (!alive) return;

        if (data.authenticated && data.user) {
          const nextUserId = data.user.id ?? null;
          setUserId(nextUserId);
          setIdentity({ name: data.user.name, email: data.user.email });
          setPhonePrompt(
            !data.user.phone?.trim() &&
              new URLSearchParams(window.location.search).get(
                "pedirTelefono",
              ) === "1",
          );
          setFaltanTerminos(!data.user.termsVersion?.trim());

          const merged = mergeRemoteUserPreferences(
            readUserPreferences(nextUserId),
            data.user,
          );
          writeUserPreferences(merged, nextUserId);
          setInterests(new Set(merged.interests));
          setCurrencies(new Set(merged.currencies));
          setMoods(new Set(merged.moods));

          if (merged.onboardingCompleted) {
            router.replace("/home");
            return;
          }
        }

        setReady(true);
      })
      .catch(() => {
        if (alive) setReady(true);
      });

    return () => {
      alive = false;
    };
  }, [router]);

  // Show session notice if coming from login
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (
      params.get("showSessionNotice") === "1" &&
      !sessionStorage.getItem("sessionNoticeShown")
    ) {
      toast.info(
        "Tu sesión permanecerá activa por 7 días en este dispositivo. Cuando vuelvas entrarás directo al home de tu cuenta.",
      );
      sessionStorage.setItem("sessionNoticeShown", "true");
    }
  }, []);

  /* El GPS ya no se dispara solo al llegar a la ciudad: pedía el permiso antes
     de que el usuario tocara nada y, si lo negaba, recibía un error de entrada.
     Ahora lo pide el botón «Usar mi ubicación actual». */

  /* Se lee del `window` y no de `useSearchParams` a propósito: este árbol se
     pinta entero en el cliente después de saber si hay sesión, así que no hay
     diferencia de hidratación que evitar, y `PACKS_ORDER` valida el valor
     antes de guardarlo. */
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const raw = params.get("plan");
    const rawModulos = params.get("modulos");
    const rawPack = params.get("pack");
    if (!raw && !rawModulos && !pareceSlugCategoria(rawPack)) return;
    setPath("business");
    if (pareceSlugCategoria(rawPack)) setPackCategoria(rawPack);
    if (raw && (PACKS_ORDER as readonly string[]).includes(raw)) {
      setPlanElegido(raw as Pack);
    }
    if (rawModulos) {
      /* Solo las claves que existen: la URL es de fuera y no se confía en ella. */
      setModulosElegidos(
        rawModulos.split(",").filter((m): m is ClaveModulo => m in MODULOS),
      );
    }
  }, []);

  /* Alto que ocupa el teclado, para `layout.tsx`: iOS Safari no encoge `dvh`
     al escribir, así que el pie con «Continuar» quedaba tapado. Solo se mide
     con un campo enfocado, para no encoger la pantalla al hacer pinch-zoom. */
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const raiz = document.documentElement;
    const update = () => {
      const activo = document.activeElement;
      const escribiendo =
        activo instanceof HTMLElement &&
        (activo.tagName === "INPUT" ||
          activo.tagName === "TEXTAREA" ||
          activo.isContentEditable);
      if (!escribiendo) {
        raiz.style.setProperty("--kb-inset", "0px");
        return;
      }
      const inset = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      raiz.style.setProperty("--kb-inset", `${Math.round(inset)}px`);
    };
    /* `focusout` llega antes de que el nuevo campo tome el foco. */
    const programar = () => window.setTimeout(update, 80);
    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    document.addEventListener("focusin", programar);
    document.addEventListener("focusout", programar);
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
      document.removeEventListener("focusin", programar);
      document.removeEventListener("focusout", programar);
      raiz.style.removeProperty("--kb-inset");
    };
  }, []);

  const handleSplashDone = useCallback(() => {
    setSplashDone(true);
    setAnimTick((t) => t + 1);
  }, []);

  /* Elegir camino no avanza: bifurca. Solo el de usuario enciende el onboarding
     de siempre; el de negocio tiene su propio recorrido. */
  const handleChoose = useCallback((next: "user" | "business") => {
    setPath(next);
    setAnimTick((t) => t + 1);
    if (next === "user") setShowOnboarding(true);
  }, []);

  /* Elegir a mano apaga el «Ubicación detectada: X» del GPS: si no, el botón
     seguía nombrando una provincia distinta de la marcada. */
  function handleSelectLocation(value: string) {
    setLocation(value);
    setGpsDetected(false);
  }

  async function handleUseGPS() {
    try {
      const pos = await getCurrentPosition({ useCache: false });
      const detected = detectNearestProvince(pos.lat, pos.lng);
      setLocation(detected.value);
      setDetectedName(detected.label);
      setGpsDetected(true);
    } catch (err) {
      const code = (err as { code?: string }).code;
      const messages = GEO_ERROR_MESSAGES as Record<string, string>;
      toast.error(
        (code && messages[code]) ||
          "No pudimos detectar tu ubicación. Elige tu provincia o inténtalo de nuevo.",
      );
      setLocation("otra");
      setDetectedName(null);
      setGpsDetected(false);
    }
  }

  function toggleInterest(value: string) {
    setInterests((prev) => {
      const next = new Set(prev);
      if (next.has(value)) next.delete(value);
      else next.add(value);
      return next;
    });
  }

  function toggleCurrency(value: string) {
    setCurrencies((prev) => {
      const next = new Set(prev);
      if (next.has(value)) next.delete(value);
      else next.add(value);
      return next;
    });
  }

  function toggleMood(value: string) {
    setMoods((prev) => {
      const next = new Set(prev);
      if (next.has(value)) next.delete(value);
      else next.add(value);
      return next;
    });
  }

  function canProceed(): boolean {
    if (currentStep === 1) return interests.size > 0;
    if (currentStep === 2) return currencies.size > 0;
    if (currentStep === 3) return moods.size > 0;
    return true;
  }

  function handleContinue() {
    if (!canProceed()) return;
    if (currentStep === TOTAL_STEPS - 1) {
      finishOnboarding();
    } else {
      goToStep(currentStep + 1);
    }
  }

  function handleBack() {
    if (currentStep === 0) return;
    goToStep(currentStep - 1);
  }

  function finishOnboarding() {
    setShowOnboarding(false);
    setShowPreferences(true);
  }

  /* El guardado del remate, en un solo sitio.
     Lo llaman los tres finales —el onboarding de usuario, el asistente de
     negocio y la salida «Ahora no»—, y no es un detalle de estilo: `POST
     /api/me` sobrescribe `locationCity`, `preferences` y `onboardingCompleted`
     con lo que llegue, así que un cuerpo recortado deja al usuario sin la ciudad
     que acaba de elegir y con el onboarding otra vez en `false`. Devuelve si se
     guardó; quien llama decide si navega. */
  const persistPreferences = useCallback(async (): Promise<boolean> => {
    /* El id se resuelve antes de armar las preferencias, y no después como
       antes: el teléfono —lo único que recoge el alta y el onboarding no vuelve
       a preguntar— está guardado bajo la clave de ese usuario, así que hay que
       saber quién es para poder leerlo. */
    let resolvedUserId = userId;
    if (!resolvedUserId) {
      try {
        const sessionData = await fetchMe<{
          authenticated?: boolean;
          user?: { id?: string } | null;
        }>();
        resolvedUserId = sessionData.authenticated
          ? (sessionData.user?.id ?? null)
          : null;
      } catch {
        resolvedUserId = null;
      }
    }

    const nextPreferences = {
      onboardingCompleted: true,
      // La identidad viene de la sesión real y no de una persona de ejemplo.
      name: identity?.name || DEFAULT_USER_PREFERENCES.name,
      email: identity?.email || DEFAULT_USER_PREFERENCES.email,
      /* El del alta. Antes iba el valor por defecto —vacío—, así que el
         onboarding pisaba lo que se acababa de escribir unos segundos antes y
         el perfil lo enseñaba en blanco. */
      phone: readUserPreferences(resolvedUserId).phone,
      location,
      /* El nombre sale de `LOCATION_META` y no de una tabla local: con las 16
         provincias, la copia de tres entradas que había aquí se quedaba corta y
         guardaba el slug en su lugar. */
      locationName: locationLabel(location),
      interests: Array.from(interests),
      moods: Array.from(moods),
      currencies: Array.from(currencies),
    };

    writeUserPreferences(
      { ...nextPreferences, onboardingCompleted: true },
      resolvedUserId,
    );

    /* Conversión del flujo: se emite antes del guardado remoto y no después
       de la navegación, porque una red lenta no debe perder el evento. */
    if (resolvedUserId) identifyUser(resolvedUserId);
    trackOnboardingCompleted({
      location,
      interests: Array.from(interests),
      moods: Array.from(moods),
      currencies: Array.from(currencies),
    });

    try {
      const response = await fetch("/api/me", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: nextPreferences.name,
          email: nextPreferences.email,
          location: nextPreferences.location,
          locationName: nextPreferences.locationName,
          interests: nextPreferences.interests,
          moods: nextPreferences.moods,
          currencies: nextPreferences.currencies,
          onboardingCompleted: true,
        }),
      });

      if (!response.ok) {
        toast.error("No pudimos guardar tus preferencias. Inténtalo de nuevo.");
        return false;
      }

      /* El onboarding acaba de escribir ciudad y preferencias: la sesión
         cacheada del módulo quedaría con lo de antes hasta recargar. */
      refreshSession();
    } catch {
      toast.error("No pudimos guardar tus preferencias. Revisa tu conexión.");
      return false;
    }

    return true;
  }, [identity, location, interests, moods, currencies, userId]);

  // Final del camino de usuario: guarda y entra al mapa.
  const handleDone = useCallback(async () => {
    if (await persistPreferences()) router.push("/home");
  }, [persistPreferences, router]);

  /* Final del camino de negocio. El negocio ya está creado —lo hizo el
     formulario— y aquí solo se cierra el onboarding. Sin pack ni servicios
     elegidos **no navega**: la última pantalla es la confirmación, y de ahí
     sale el usuario con su botón. Con una elección, en cambio, se va derecho a
     los planes con eso marcado: la solicitud queda pendiente, pero el pago
     puede hacerse ya y la suscripción se aplica cuando administración aprueba
     el negocio. */
  const handleBusinessSubmitted = useCallback(() => {
    setBusinessDone(true);
    void persistPreferences();
    if (packCategoria) {
      router.push(`/business?seccion=planes&pack=${packCategoria}`);
    } else if (planElegido) {
      router.push(`/business?seccion=planes&plan=${planElegido}`);
    } else if (modulosElegidos.length > 0) {
      router.push(
        `/business?seccion=planes&modulos=${modulosElegidos.join(",")}`,
      );
    }
  }, [persistPreferences, planElegido, modulosElegidos, packCategoria, router]);

  /* «Ahora no»: sale del asistente sin crear ningún negocio. Marca el onboarding
     como completado igual, que es lo que evita que al volver a entrar se repita
     el recorrido entero. */
  const handleBusinessSkip = useCallback(async () => {
    /* Dentro del formulario (paso 1 en adelante) ya puede haber datos
       escritos, y salir los pierde. El `confirm` nativo y no un diálogo
       propio: es una sola pregunta de sí o no y no pesa nada. */
    if (
      businessStep > 0 &&
      !window.confirm("¿Salir sin enviar? Se pierde lo que has escrito.")
    ) {
      return;
    }
    if (await persistPreferences()) router.push("/home");
  }, [businessStep, persistPreferences, router]);

  /* Vuelve al paso del que se venía (el último), no al primero. */
  function handlePrefBack() {
    setShowPreferences(false);
    setShowOnboarding(true);
    goToStep(TOTAL_STEPS - 1);
  }

  /* Guarda el teléfono que pide la ventana de Google. Se escribe también en
     `localStorage` porque `persistPreferences` lo lee de ahí al terminar el
     onboarding. */
  async function handleSavePhone() {
    if (phoneSaving) return;
    const value = phoneInput.trim();
    if (phonePrompt && value.length < 6) {
      setPhoneError("Escribe un número de teléfono válido.");
      setPhoneErrorEn("phone");
      return;
    }
    if (faltanTerminos && !aceptaTerminos) {
      setPhoneError("Acepta los términos y la política de privacidad para continuar.");
      setPhoneErrorEn("terms");
      return;
    }

    setPhoneSaving(true);
    setPhoneError(null);
    setPhoneErrorEn(null);
    try {
      /* Solo viaja lo que falta: mandar `phone` vacío lo borraría. */
      const body: { phone?: string; termsVersion?: string } = {};
      if (phonePrompt) body.phone = value;
      if (faltanTerminos) body.termsVersion = TERMS_VERSION;
      const response = await fetch("/api/me", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!response.ok) throw new Error();

      refreshSession();
      if (phonePrompt) {
        writeUserPreferences(
          { ...readUserPreferences(userId), phone: value },
          userId,
        );
      }
      setPhonePrompt(false);
      setFaltanTerminos(false);
    } catch {
      setPhoneError("No pudimos guardarlo. Revisa tu conexión.");
      setPhoneErrorEn(null);
    } finally {
      setPhoneSaving(false);
    }
  }

  /* Sin `return null` mientras carga la sesión: el splash se pinta desde el
     primer render y tapa esa espera. Lo que va debajo se gatea con `ready`. */
  return (
    <OnboardingShell>
      {!splashDone && (
        <WelcomeSplash ready={ready} onComplete={handleSplashDone} />
      )}

      {/* La ventana del teléfono. Bloquea el onboarding: se cierra al guardar,
          que es lo único que la cierra. */}
      <Dialog open={phonePrompt || faltanTerminos}>
        <DialogContent
          hideClose
          onEscapeKeyDown={(event) => event.preventDefault()}
          onInteractOutside={(event) => event.preventDefault()}
        >
          <DialogHeader>
            <DialogTitle>
              {phonePrompt ? "¿Cuál es tu teléfono?" : "Antes de empezar"}
            </DialogTitle>
            <DialogDescription>
              {phonePrompt
                ? "Lo usamos para contactarte sobre tu cuenta en La Verde."
                : "Acepta los términos para terminar de crear tu cuenta."}
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={(event) => {
              event.preventDefault();
              void handleSavePhone();
            }}
            className="flex flex-col gap-gap-md"
          >
            {phonePrompt && (
              <label className="flex flex-col gap-gap-xs">
                <span className="font-lv-display text-meta font-semibold text-ink-soft/75">
                  Teléfono
                </span>
                {/* Mismo campo que el acceso (`auth-field`, `rounded-xl`): es la
                    pantalla siguiente y no debe verse distinto. */}
                <span className="auth-field flex items-center gap-gap-sm rounded-xl border border-ink/10 bg-sand-warm px-gap-sm h-12 transition-colors duration-500 ease-outquint focus-within:border-verde-400 focus-within:bg-white focus-within:ring-2 focus-within:ring-verde-400/20">
                  <input
                    type="tel"
                    value={phoneInput}
                    onChange={(event) => setPhoneInput(event.target.value)}
                    autoComplete="tel"
                    inputMode="tel"
                    required
                    autoFocus
                    aria-invalid={phoneError && phoneErrorEn === "phone" ? true : undefined}
                    aria-describedby={
                      phoneError && phoneErrorEn === "phone" ? "onboarding-error" : undefined
                    }
                    className="flex-1 min-w-0 bg-transparent text-body text-ink outline-none placeholder:text-ink-soft/75"
                    placeholder="+53 5 123 4567"
                  />
                </span>
              </label>
            )}

            {/* Misma casilla y mismo texto que el alta (`auth-card.tsx`), con
                las mismas clases para que el modo oscuro la cubra igual. */}
            {faltanTerminos && (
              <label className="auth-terms-label flex items-start gap-gap-sm text-meta leading-relaxed text-ink-soft">
                <input
                  type="checkbox"
                  checked={aceptaTerminos}
                  onChange={(event) => setAceptaTerminos(event.target.checked)}
                  required
                  aria-invalid={phoneError && phoneErrorEn === "terms" ? true : undefined}
                  aria-describedby={
                    phoneError && phoneErrorEn === "terms" ? "onboarding-error" : undefined
                  }
                  className="auth-terms-checkbox mt-0.5 size-4 shrink-0 accent-verde-500"
                />
                <span>
                  He leído y acepto los{" "}
                  <Link
                    href="/terminos"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="auth-terms-link font-semibold text-verde-600 underline underline-offset-2 transition-colors duration-500 ease-outquint hover:text-verde-700"
                  >
                    términos y la política de privacidad
                  </Link>
                  , incluido el tratamiento de mis datos tal como se describe ahí.
                </span>
              </label>
            )}

            {phoneError && (
              <p id="onboarding-error" role="alert" className="text-meta text-destructive">
                {phoneError}
              </p>
            )}

            <button
              type="submit"
              disabled={phoneSaving}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full font-lv-display text-sm font-semibold bg-verde-400 text-verde-950 shadow-primary-halo transition duration-500 ease-outquint min-h-12 hover:bg-verde-300 active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {phoneSaving ? "Guardando…" : "Continuar"}
            </button>
          </form>
        </DialogContent>
      </Dialog>

      {/* La bifurcación, antes de todo lo demás. Aquí no hay «Saltar»: elegir
          es la única salida, y las dos tarjetas caben en una pantalla. */}
      {splashDone && path === null && (
        <div className="flex h-full flex-col">
          <div className="flex-1 overflow-y-auto scrollbar-hide px-5 pb-4 pt-[max(24px,env(safe-area-inset-top))]">
            <TypeChoice onChoose={handleChoose} />
          </div>
        </div>
      )}

      {path === "user" && showOnboarding && (
        <div
          className="flex flex-col h-full"
          style={{ display: showOnboarding ? "flex" : "none" }}
        >
          {/* Barra de progreso y «Saltar» en la misma fila. En el último paso
              «Saltar» sobra, pero se oculta con `invisible` para que la barra
              no cambie de ancho. */}
          <div className={STEP_HEADER}>
            <StepBar currentStep={currentStep} totalSteps={TOTAL_STEPS} />
            <button
              type="button"
              onClick={finishOnboarding}
              className={cn(
                SKIP_BUTTON,
                currentStep >= TOTAL_STEPS - 1 && "invisible",
              )}
            >
              Saltar
            </button>
          </div>

          <div className="flex-1 relative overflow-hidden">
            <div
              className="flex h-full transition-transform [transition-duration:400ms] [transition-timing-function:cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none"
              style={{ transform: `translateX(-${currentStep * 100}%)` }}
            >
              {/* Step 0: Location. El cuerpo lo comparte con el asistente de
                  negocio; aquí se le pasa `SlideContent` para que cada capa
                  entre con su retardo, como antes de extraerlo. */}
              <Slide
                key={`slide-0-${animTick}`}
                step={0}
                currentStep={currentStep}
              >
                <LocationScreen
                  location={location}
                  onSelect={handleSelectLocation}
                  gpsDetected={gpsDetected}
                  gpsLabel={detectedName ?? undefined}
                  onUseGPS={handleUseGPS}
                  layer={(content, delay) => (
                    <SlideContent delay={delay}>{content}</SlideContent>
                  )}
                />
              </Slide>

              {/* Step 1: Interests */}
              <Slide
                key={`slide-1-${animTick}`}
                step={1}
                currentStep={currentStep}
              >
                <SlideContent delay={50}>
                  <SlideIcon>
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={1.5}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
                    </svg>
                  </SlideIcon>
                </SlideContent>
                <SlideContent delay={100}>
                  <h1 className="font-lv-display text-h2 font-bold leading-tight tracking-[-0.02em] text-ink mb-1">
                    ¿Qué te gusta hacer?
                  </h1>
                </SlideContent>
                <SlideContent delay={150}>
                  <p className="text-ink-soft/75 text-body leading-relaxed mb-6">
                    Selecciona tus tipos de lugares favoritos. La IA aprenderá
                    tus gustos.
                  </p>
                </SlideContent>
                <SlideContent delay={200} className="chip-grid">
                  <div className="flex flex-wrap gap-2">
                    {categories.map((cat, i) => (
                      <div
                        key={cat.value}
                        className="animate-chip-pop"
                        style={{
                          animationDelay: `${200 + i * 30}ms`,
                          animationFillMode: "both",
                        }}
                      >
                        <PreferenceChip
                          selected={interests.has(cat.value)}
                          icon={cat.icon}
                          label={cat.label}
                          onClick={() => toggleInterest(cat.value)}
                        />
                      </div>
                    ))}
                  </div>
                </SlideContent>
              </Slide>

              {/* Step 2: Currencies */}
              <Slide
                key={`slide-2-${animTick}`}
                step={2}
                currentStep={currentStep}
              >
                <SlideContent delay={50}>
                  <SlideIcon>
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={1.5}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <circle cx="12" cy="12" r="10" />
                      <path d="M8 8h8M8 12h6M8 16h4" />
                    </svg>
                  </SlideIcon>
                </SlideContent>
                <SlideContent delay={100}>
                  <h1 className="font-lv-display text-h2 font-bold leading-tight tracking-[-0.02em] text-ink mb-1">
                    ¿Qué monedas usas?
                  </h1>
                </SlideContent>
                <SlideContent delay={150}>
                  <p className="text-ink-soft/75 text-body leading-relaxed mb-6">
                    Selecciona las monedas con las que pagas. Filtraremos
                    lugares según tu preferencia.
                  </p>
                </SlideContent>
                <SlideContent delay={200}>
                  <div className="flex flex-col gap-3">
                    {currencyOptions.map((cur, i) => (
                      <div
                        key={cur.value}
                        className="animate-fade-up"
                        style={{
                          animationDelay: `${200 + i * 40}ms`,
                          animationFillMode: "both",
                        }}
                      >
                        <CurrencyToggle
                          code={cur.code}
                          name={cur.name}
                          active={currencies.has(cur.value)}
                          onClick={() => toggleCurrency(cur.value)}
                        />
                      </div>
                    ))}
                  </div>
                </SlideContent>
              </Slide>

              {/* Step 3: Moods */}
              <Slide
                key={`slide-3-${animTick}`}
                step={3}
                currentStep={currentStep}
              >
                <SlideContent delay={50}>
                  <SlideIcon>
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={1.5}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <circle cx="12" cy="12" r="10" />
                      <path d="M8 14s1.5 2 4 2 4-2 4-2" />
                      <path d="M9 9h.01M15 9h.01" />
                    </svg>
                  </SlideIcon>
                </SlideContent>
                <SlideContent delay={100}>
                  <h1 className="font-lv-display text-h2 font-bold leading-tight tracking-[-0.02em] text-ink mb-1">
                    ¿Qué ambiente buscas?
                  </h1>
                </SlideContent>
                <SlideContent delay={150}>
                  <p className="text-ink-soft/75 text-body leading-relaxed mb-6">
                    Cuéntanos el tipo de planes que te gustan para
                    recomendaciones más precisas.
                  </p>
                </SlideContent>
                <SlideContent delay={200} className="chip-grid">
                  <div className="flex flex-wrap gap-2">
                    {moodOptions.map((mood, i) => (
                      <div
                        key={mood.value}
                        className="animate-chip-pop"
                        style={{
                          animationDelay: `${200 + i * 30}ms`,
                          animationFillMode: "both",
                        }}
                      >
                        <PreferenceChip
                          selected={moods.has(mood.value)}
                          icon={mood.icon}
                          label={mood.label}
                          onClick={() => toggleMood(mood.value)}
                        />
                      </div>
                    ))}
                  </div>
                </SlideContent>
              </Slide>
            </div>
          </div>

          <StepDots currentStep={currentStep} totalSteps={TOTAL_STEPS} />

          <div className="px-5 pb-[max(16px,env(safe-area-inset-bottom))] pt-4 bg-gradient-to-t from-sand-warm via-sand-warm to-transparent flex gap-3 flex-shrink-0">
            {currentStep > 0 && (
              <button
                onClick={handleBack}
                className="inline-flex items-center justify-center gap-2 flex-1 px-6 py-3 rounded-full font-lv-display text-sm font-semibold border border-ink/10 bg-white text-ink transition duration-500 ease-outquint min-h-12 hover:bg-verde-50 active:scale-[0.98]"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.8}
                  className="size-[18px]"
                >
                  <path d="M19 12H5M12 19l-7-7 7-7" />
                </svg>
                Atrás
              </button>
            )}
            <button
              onClick={handleContinue}
              disabled={!canProceed()}
              className="inline-flex items-center justify-center gap-2 flex-1 px-6 py-3 rounded-full font-lv-display text-sm font-semibold bg-verde-400 text-verde-950 shadow-primary-halo transition duration-500 ease-outquint min-h-12 hover:bg-verde-300 active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed disabled:transform-none"
            >
              {/* Desactivado, el botón dice qué falta: un «Continuar» gris sin
                  explicación se lee como un fallo. */}
              {!canProceed()
                ? "Elige al menos una"
                : currentStep === TOTAL_STEPS - 1
                  ? "Comenzar"
                  : "Continuar"}
            </button>
          </div>
        </div>
      )}

      {/* El camino del negocio. Comparte armazón con el de usuario —carcasa,
          barra de estado y barra de progreso, de 7 en vez de 4—, pero la
          navegación la lleva el propio formulario, que es donde vive la
          validación de cada paso. */}
      {ready && path === "business" && (
        <div className="flex flex-col h-full">
          {!businessDone ? (
            <div className={STEP_HEADER}>
              <StepBar
                currentStep={businessStep}
                totalSteps={businessTotalSteps}
              />
              {/* La única salida del asistente, en el mismo sitio en todos los
                  pasos. Antes en la ciudad iba aquí y en las secciones abajo,
                  encima de «Atrás», con 30 px de alto. */}
              <button
                type="button"
                onClick={() => void handleBusinessSkip()}
                className={SKIP_BUTTON}
              >
                Ahora no
              </button>
            </div>
          ) : (
            <div className="pt-[env(safe-area-inset-top)]" />
          )}

          {/* Los dos tramos van montados a la vez y se turnan con `hidden`. No
              es un capricho: si «Atrás» desde la primera sección desmontara el
              formulario, volver a la ciudad costaría todo lo escrito. */}
          <div
            className={cn(
              "min-h-0 flex-1 flex-col",
              businessStep === 0 ? "flex" : "hidden",
            )}
          >
            <div className="flex-1 overflow-y-auto scrollbar-hide px-5 pt-1">
              <LocationScreen
                location={location}
                onSelect={handleSelectLocation}
                gpsDetected={gpsDetected}
                gpsLabel={detectedName ?? undefined}
                onUseGPS={handleUseGPS}
              />
            </div>

            <div className="px-5 pb-[max(16px,env(safe-area-inset-bottom))] pt-4 bg-gradient-to-t from-sand-warm via-sand-warm to-transparent flex flex-shrink-0">
              <button
                onClick={() => setBusinessStep(1)}
                className="inline-flex items-center justify-center gap-2 flex-1 px-6 py-3 rounded-full font-lv-display text-sm font-semibold bg-verde-400 text-verde-950 shadow-primary-halo transition duration-500 ease-outquint min-h-12 hover:bg-verde-300 active:scale-[0.98]"
              >
                Continuar
              </button>
            </div>
          </div>

          <div
            className={cn(
              "min-h-0 flex-1 flex-col",
              businessStep === 0 ? "hidden" : "flex",
            )}
          >
            {/* El catálogo se carga aquí mismo: este árbol está fuera de
                `(main)`, que es donde vive el provider, y el desplegable de
                categorías lo necesita. */}
            <PlacesProvider>
              <BusinessForm
                variant="wizard"
                onStepChange={(step) => setBusinessStep(step + 1)}
                onBack={() => setBusinessStep(0)}
                onSubmitted={handleBusinessSubmitted}
                skipPlan={skipPlan}
              />
            </PlacesProvider>
          </div>
        </div>
      )}

      {showPreferences && (
        <div className="flex flex-col h-full animate-fade-up">
          <PreferencesScreen
            locationName={locationLabel(location)}
            interests={Array.from(interests).map((v) => ({
              value: v,
              label: INTEREST_NAMES[v] ?? v,
            }))}
            moods={Array.from(moods).map((v) => ({
              value: v,
              label: MOOD_NAMES[v] ?? v,
            }))}
            currencies={Array.from(currencies).map((v) => ({
              value: v,
              label: CURRENCY_NAMES[v] ?? v,
            }))}
            onBack={handlePrefBack}
            onDone={handleDone}
          />
        </div>
      )}
    </OnboardingShell>
  );
}

function Slide({
  step,
  currentStep,
  children,
}: {
  step: number;
  currentStep: number;
  children: React.ReactNode;
}) {
  const isActive = step === currentStep;
  return (
    /* Los cuatro pasos están montados a la vez (el carrusel los desplaza con
       `translateX`). `inert` saca los que no se ven del foco y del lector de
       pantalla: sin él, Tab llegaba a chips fuera de la pantalla y se leían
       cuatro `<h1>` seguidos. */
    <div
      className="min-w-full px-5 flex flex-col overflow-y-auto scrollbar-hide"
      data-active={isActive}
      inert={!isActive}
    >
      {children}
    </div>
  );
}

function SlideIcon({ children }: { children: React.ReactNode }) {
  return (
    <div className="size-16 rounded-2xl bg-verde-50 flex items-center justify-center mb-6 flex-shrink-0 mt-2">
      <div className="size-8 text-verde-700">{children}</div>
    </div>
  );
}

function SlideContent({
  children,
  delay,
  className,
}: {
  children: React.ReactNode;
  delay: number;
  className?: string;
}) {
  return (
    <div
      className={cn("animate-fade-up", className)}
      style={{ animationDelay: `${delay}ms`, animationFillMode: "both" }}
    >
      {children}
    </div>
  );
}
