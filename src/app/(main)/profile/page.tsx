"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Save } from "lucide-react";
import { EASE } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { fetchMe, refreshSession } from "@/lib/session-client";
import { clavePerfil, guardarSnapshot } from "@/lib/offline/store";
import { construirPerfilSnapshot } from "@/lib/offline/snapshots";
import { mensajeDeRed } from "@/lib/errores-red";
import { UserMenu } from "@/components/layout/user-menu";
import { BotonVolver } from "@/components/layout/boton-volver";
import { DetailsView } from "@/components/profile/details-view";
import { PlacesView } from "@/components/profile/places-view";
import { PreferencesView } from "@/components/profile/preferences-view";
import { SettingsView } from "@/components/profile/settings-view";
import {
  ProjectsView,
  type ProjectFlow,
} from "@/components/profile/projects-view";
import { Skeleton } from "@/components/ui";
import {
  DOCK_ITEMS,
  ProfileDock,
  type ProfileView,
} from "@/components/profile/profile-dock";
import {
  locationLabel,
  readUserPreferences,
  mergeRemoteUserPreferences,
  writeUserPreferences,
  type UserPreferences,
} from "@/lib/user-preferences-store";

/* El halo del botón primario del sistema, para el guardado de la cabecera. */
const SAVE_BTN =
  "bg-verde-400 text-verde-950 shadow-primary-halo hover:bg-verde-300 transition duration-500 ease-outquint font-lv-display font-semibold cursor-pointer";

/**
 * Armazón del perfil. Las tres secciones se cambian con el dock, sin tocar la
 * URL —el mismo criterio que sigue el panel de negocio—, así que el formulario
 * conserva lo escrito sin guardar al irse a mirar «Sobre mí» y volver.
 *
 * El estado de las preferencias vive aquí y no en la vista del formulario
 * porque el botón de guardar está en la cabecera, que es del armazón. Por eso
 * ese botón solo se pinta donde hay algo que guardar: «Info» y «Sobre mí». El
 * alta de negocio y proyecto se abre desde «Info» y no tiene entrada propia en
 * el dock.
 */
export default function ProfilePage() {
  const [view, setView] = useState<ProfileView>("perfil");
  /* Qué alta se abrió desde las tarjetas de «Info». El dock no tiene una
     sección de negocio propia: el flujo solo se alcanza desde ahí. */
  const [projectFlow, setProjectFlow] = useState<ProjectFlow>("business");
  const [prefs, setPrefs] = useState<UserPreferences | null>(null);
  const [saved, setSaved] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [role, setRole] = useState<string | null>(null);
  const [hasBusiness, setHasBusiness] = useState(false);
  /* Si `/api/me` ya contestó. La actividad no puede leer la clave del usuario
     antes de saber cuál es, o leería la de invitado y enseñaría otra cosa. */
  const [sesionResuelta, setSesionResuelta] = useState(false);
  const [errorGuardado, setErrorGuardado] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  /* La sección se puede pedir desde la URL, y hace falta que se pueda: «Para tu
     negocio» del menú lleva aquí, y el armazón no cambia de ruta —las cuatro
     secciones son la misma página—, así que sin esto el enlace dejaría a quien
     llega en «Perfil» buscando la pestaña a mano.

     Se lee de `window.location` y no con `useSearchParams`, que obligaría a
     envolver la página en un `Suspense` y a renunciar al HTML estático que hoy
     se sirve. Para leer un parámetro una vez al montar, no compensa. */
  /* La sección se puede pedir desde la URL y se vuelve a leer al usar atrás o
     adelante. Es la misma página, así que el formulario que se está escribiendo
     no se pierde al moverse entre secciones. */
  useEffect(() => {
    function aplicarSeccionDesdeUrl() {
      const params = new URLSearchParams(window.location.search);
      const section = params.get("seccion");
      if (section === "proyectos") {
        window.location.replace("/projects");
        return;
      }
      /* «negocio» ya no es una pestaña: los enlaces viejos
         (`/profile?seccion=negocio`) siguen existiendo fuera de esta página, así
         que llevan al alta correspondiente en vez de quedarse en «Mi perfil». */
      if (section === "negocio") {
        setProjectFlow(
          params.get("modo") === "proyecto" ? "registration" : "business",
        );
        setView("negocio");
        return;
      }
      if (section && DOCK_ITEMS.some((item) => item.id === section)) {
        setView(section as ProfileView);
        return;
      }
      setView("perfil");
    }

    aplicarSeccionDesdeUrl();
    window.addEventListener("popstate", aplicarSeccionDesdeUrl);
    return () => window.removeEventListener("popstate", aplicarSeccionDesdeUrl);
  }, []);

  /* Cambiar de sección sí deja un paso en el historial, para que «atrás»
     devuelva a la sección anterior y no fuera del perfil. La URL se puede
     compartir y recargar. */
  function changeView(next: ProfileView, flow?: ProjectFlow) {
    setView(next);
    if (flow) setProjectFlow(flow);

    const url = new URL(window.location.href);
    if (next === "perfil") {
      url.searchParams.delete("seccion");
      url.searchParams.delete("modo");
    } else {
      url.searchParams.set("seccion", next);
      if (next === "negocio" && (flow ?? projectFlow) === "registration") {
        url.searchParams.set("modo", "proyecto");
      } else {
        url.searchParams.delete("modo");
      }
    }
    window.history.pushState({ seccion: next }, "", url);
  }

  function openProjectFlow(flow: ProjectFlow) {
    /* El `modo` va en la URL: sin él, recargar esta vista abría el alta de
       negocio aunque se hubiera entrado a la de proyecto. */
    changeView("negocio", flow);
  }

  useEffect(() => {
    const localPrefs = readUserPreferences(userId);
    setPrefs(localPrefs);

    fetchMe<{
      authenticated: boolean;
      user: {
        id?: string;
        name: string;
        email: string;
        phone?: string | null;
        locationCity?: string | null;
        onboardingCompleted?: boolean;
        role?: string | null;
        business?: { isActive: boolean } | null;
        preferences?: {
          interests?: string[];
          moods?: string[];
          currencies?: string[];
        } | null;
      } | null;
    }>()
      .then((data) => {
        setSesionResuelta(true);
        const user = data.user;
        if (!data.authenticated || !user) return;

        const nextUserId = user.id ?? null;
        setUserId(nextUserId);
        setRole(user.role ?? null);
        setHasBusiness(Boolean(user.business));
        const nextLocalPrefs = mergeRemoteUserPreferences(
          readUserPreferences(nextUserId),
          user,
        );

        const nextName = user.name || nextLocalPrefs.name;
        const nextEmail = user.email || nextLocalPrefs.email;
        /* El teléfono llega de la cuenta desde que tiene columna. El local
           queda de red para quien lo escribió antes de que existiera: se enseña
           y se guarda en el primer «Guardar cambios». */
        const nextPhone = user.phone || nextLocalPrefs.phone;

        /* Copia de lectura para el modo offline. Se guarda con el `fetchMe`
           correcto, que es el único momento en que el servidor ha confirmado
           quién es el usuario y qué preferencias tiene. */
        if (nextUserId)
          void guardarSnapshot({
            key: clavePerfil(nextUserId),
            data: construirPerfilSnapshot({
              user: {
                id: nextUserId,
                name: nextName,
                email: nextEmail,
                phone: nextPhone,
                locationCity: user.locationCity,
              },
              preferences: {
                ...nextLocalPrefs,
                name: nextName,
                email: nextEmail,
                phone: nextPhone,
              },
            }),
          });

        setPrefs((current) => {
          const merged = {
            ...(current ?? nextLocalPrefs),
            ...nextLocalPrefs,
            name: nextName,
            email: nextEmail,
            phone: nextPhone,
          };
          writeUserPreferences(merged, nextUserId);
          return merged;
        });
      })
      .catch(() => {
        // Si no hay sesión o falla la red, se queda con las preferencias locales.
        setSesionResuelta(true);
      });
  }, []);

  const title =
    view === "negocio"
      ? projectFlow === "business"
        ? "Registrar negocio"
        : "Registrar proyecto"
      : (DOCK_ITEMS.find((item) => item.id === view)?.label ?? "Perfil");

  if (!prefs) {
    /* Armazón con la forma de lo que viene: título y tres campos al ancho del
       formulario real. Un texto suelto no anticipa nada; el skeleton evita el
       salto cuando llegan las preferencias (DESIGN.md: nunca spinner o texto
       solo donde el layout es predecible). */
    return (
      <div className="min-h-dvh bg-sand font-lv text-ink">
        <TopBar title={title} />
        <div className="mx-auto w-full max-w-md px-gutter pt-gap-xl" aria-busy>
          <Skeleton className="h-[24px] w-[45%]" />
          <div className="mt-gap-md flex flex-col gap-4">
            <div className="space-y-2">
              <Skeleton className="h-[12px] w-[30%]" />
              <Skeleton className="h-[44px] w-full rounded-xl" />
            </div>
            <div className="space-y-2">
              <Skeleton className="h-[12px] w-[40%]" />
              <Skeleton className="h-[44px] w-full rounded-xl" />
            </div>
            <div className="space-y-2">
              <Skeleton className="h-[12px] w-[25%]" />
              <Skeleton className="h-[44px] w-full rounded-xl" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  function set<K extends keyof UserPreferences>(
    key: K,
    value: UserPreferences[K],
  ) {
    setPrefs((p) => (p ? { ...p, [key]: value } : p));
  }

  function toggle(
    listKey: "interests" | "moods" | "currencies",
    value: string,
  ) {
    setPrefs((p) => {
      if (!p) return p;
      const next = p[listKey].includes(value)
        ? p[listKey].filter((v) => v !== value)
        : [...p[listKey], value];
      return { ...p, [listKey]: next };
    });
  }

  async function handleSave() {
    if (!prefs || guardando) return;

    setGuardando(true);
    setErrorGuardado(null);

    writeUserPreferences(
      {
        ...prefs,
        onboardingCompleted: true,
        locationName: locationLabel(prefs.location),
      },
      userId,
    );

    try {
      /* El correo no viaja: es el de acceso y esta ruta no puede cambiarlo de
         verdad. Mandarlo solo servía para que una copia local vieja pisara el
         de la cuenta. */
      const { email: _email, ...datos } = prefs;
      const response = await fetch("/api/me", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ...datos,
          onboardingCompleted: true,
          location: prefs.location,
          locationName: locationLabel(prefs.location),
        }),
      });

      if (!response.ok) {
        /* No se puede decir «guardado» si el servidor no lo confirmó. La copia
           local se queda, pero el aviso es explícito y persistente. */
        setErrorGuardado(
          response.status >= 500
            ? "El servidor no pudo guardar el perfil. Inténtalo otra vez."
            : "No se pudo guardar el perfil. Revisa los datos e inténtalo otra vez.",
        );
        return;
      }

      /* El perfil acaba de cambiar: la sesión cacheada del módulo ya no vale y
         el menú de usuario la estaría leyendo vieja hasta recargar. */
      refreshSession();
      const data = (await response.json()) as {
        authenticated: boolean;
        user: { name?: string; email?: string } | null;
      };

      const savedUser = data.user;
      if (data.authenticated && savedUser) {
        setPrefs((current) => ({
          ...(current ?? prefs),
          name: savedUser.name || current?.name || prefs.name,
          email: savedUser.email || current?.email || prefs.email,
        }));
      }
    } catch (error) {
      /* Antes esto se callaba y el usuario creía haber guardado. El mensaje
         distingue «sin conexión» de un fallo del servidor. */
      setErrorGuardado(mensajeDeRed(error, "No se pudo guardar el perfil."));
      return;
    } finally {
      setGuardando(false);
    }

    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  return (
    <div className="min-h-dvh bg-sand font-lv text-ink">
      <TopBar title={title} initial={prefs.name.charAt(0)}>
        {(view === "perfil" || view === "preferencias") && (
          <motion.button
            type="button"
            whileTap={{ scale: 0.98 }}
            onClick={handleSave}
            className={cn(
              SAVE_BTN,
              "flex h-11 shrink-0 items-center gap-gap-xs rounded-full px-gap-md text-small",
            )}
          >
            <motion.span
              key={saved ? "saved" : "save"}
              initial={{ y: 6, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ type: "spring", stiffness: 400, damping: 25 }}
              className="inline-flex items-center gap-[6px]"
            >
              <Save size={15} strokeWidth={1.8} />
              {saved ? "Guardado" : "Guardar"}
            </motion.span>
          </motion.button>
        )}
      </TopBar>

      {errorGuardado && (
        <div
          role="alert"
          className="mx-auto flex w-full max-w-lg flex-wrap items-center gap-3 px-gap-sm pt-gap-sm sm:px-gap-md"
        >
          <p className="flex-1 rounded-xl border border-destructive/25 bg-destructive/10 px-3 py-[7px] text-meta font-medium text-destructive">
            {errorGuardado}
          </p>
          <button
            type="button"
            onClick={() => void handleSave()}
            className="rounded-full border border-ink/10 bg-white px-3 py-[6px] text-meta font-semibold text-ink transition-colors duration-300 hover:border-verde-300 hover:text-verde-700"
          >
            Reintentar
          </button>
        </div>
      )}

      <div className="mx-auto max-w-lg px-gap-sm pt-gap-lg pb-dock-clear sm:px-gap-md">
        <AnimatePresence mode="wait">
          <motion.div
            key={view}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.4, ease: EASE }}
          >
            {view === "perfil" && (
              <DetailsView
                prefs={prefs}
                set={set}
                hasBusiness={hasBusiness}
                role={role}
                onRegisterBusiness={() => openProjectFlow("business")}
                onRegisterProject={() => openProjectFlow("registration")}
                onOpenPreferences={() => changeView("preferencias")}
              />
            )}
            {view === "lugares" && (
              <PlacesView userId={userId} sesionResuelta={sesionResuelta} />
            )}
            {view === "preferencias" && (
              <PreferencesView prefs={prefs} toggle={toggle} />
            )}
            {view === "negocio" && (
              <ProjectsView
                flow={projectFlow}
                onBack={() => changeView("perfil")}
              />
            )}
            {view === "ajustes" && <SettingsView />}
          </motion.div>
        </AnimatePresence>
      </div>

      <ProfileDock view={view} onChange={changeView} />
    </div>
  );
}

/* Barra superior del perfil. Misma geometría que la del panel de negocios:
   barra clara translúcida con hairline de tinta y alto `h-header`. El título
   dice la sección activa, no «Perfil» fijo: con tres secciones, una barra que
   siempre diga lo mismo deja de orientar. */
function TopBar({
  title,
  initial,
  children,
}: {
  title: string;
  initial?: string;
  children?: React.ReactNode;
}) {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    let previousY = window.scrollY;

    function handleScroll() {
      const currentY = window.scrollY;
      if (currentY <= 24 || currentY < previousY) {
        setVisible(true);
      } else if (currentY > previousY) {
        setVisible(false);
      }
      previousY = currentY;
    }

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  return (
    <motion.header
      animate={{ y: visible ? 0 : -100, opacity: visible ? 1 : 0 }}
      transition={{ duration: 0.3, ease: EASE }}
      className="safe-top sticky top-0 z-50 flex h-header items-center gap-2 border-b border-ink/5 bg-sand-warm/90 px-3 backdrop-blur-[16px] sm:gap-gap-sm sm:px-gap-md"
    >
      <BotonVolver label="Volver atrás" />
      <h1 className="truncate font-lv-display text-[18px] font-bold tracking-[-0.02em] text-ink">
        {title}
      </h1>
      <div className="min-w-0 flex-1" />
      {children}
      <UserMenu initial={initial} />
    </motion.header>
  );
}
