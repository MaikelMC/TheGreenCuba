"use client";

import { motion } from "motion/react";
import {
  ArrowRight,
  User,
  Mail,
  Phone,
  MapPin,
  Heart,
  Music,
  Wallet,
  CreditCard,
  Store,
  Megaphone,
} from "lucide-react";
import { EASE } from "@/lib/motion";
import { cn } from "@/lib/utils";
import {
  CUBA_PROVINCES,
  locationLabel,
  type UserPreferences,
} from "@/lib/user-preferences-store";
import { SUPPORT_EMAIL } from "@/lib/legal";
import { focusProfileControl } from "@/components/profile/focus-profile-control";
import { FormSection, FormSections } from "@/components/business/form-section";
import { KynariEmpleosCard } from "@/components/business/kynari-card";

const INTERESTS = [
  { value: "cafes", label: "Cafeterías" },
  { value: "restaurantes", label: "Restaurantes" },
  { value: "discotecas", label: "Discotecas" },
  { value: "mercados", label: "Mercados" },
  { value: "bares", label: "Bares & Noche" },
  { value: "playas", label: "Playas" },
  { value: "cultura", label: "Cultura & Arte" },
  { value: "fitness", label: "Deporte & Fitness" },
];

const MOODS = [
  { value: "tranquilo", label: "Tranquilo" },
  { value: "fiesta", label: "Fiesta & Rumba" },
  { value: "romantico", label: "Romántico" },
  { value: "familiar", label: "Familiar" },
  { value: "cultural", label: "Cultural" },
  { value: "aventura", label: "Aventura" },
  { value: "trabajo", label: "Trabajo & Estudio" },
  { value: "salud", label: "Salud & Bienestar" },
];

/* Las divisas y las formas de pago se guardan en la misma lista (`currencies`)
   porque el recomendador puntúa con ellas igual, pero se eligen en dos bloques
   distintos: «Transferencia» no es una moneda y mezclarla con USD o CUP hacía
   que la sección se leyera como una lista de precios. */
const CURRENCY_OPTIONS = [
  { value: "mlc", label: "USD Clásica" },
  { value: "cup", label: "CUP" },
  { value: "usd", label: "USD" },
  { value: "eur", label: "EUR" },
];

const PAYMENT_OPTIONS = [{ value: "transfer", label: "Transferencia" }];

type TogglePreference = (
  listKey: "interests" | "moods" | "currencies",
  value: string,
) => void;

interface DetailsViewProps {
  prefs: UserPreferences;
  set: <K extends keyof UserPreferences>(
    key: K,
    value: UserPreferences[K],
  ) => void;
  hasBusiness: boolean;
  role?: string | null;
  onRegisterBusiness: () => void;
  onRegisterProject: () => void;
  onOpenPreferences: () => void;
}

const ROLE_LABEL: Record<string, string> = {
  user: "Cuenta personal",
  owner: "Cuenta de negocio",
  admin: "Administrador",
};

/** «Mi perfil»: los datos de la cuenta y las puertas al alta de negocio o proyecto. */
export function DetailsView({
  prefs,
  set,
  hasBusiness,
  role,
  onRegisterBusiness,
  onRegisterProject,
  onOpenPreferences,
}: DetailsViewProps) {
  return (
    <div
      className="flex flex-col gap-gap-xl"
      onPointerDownCapture={focusProfileControl}
    >
      <ProfileHero
        prefs={prefs}
        role={role}
        onOpenPreferences={onOpenPreferences}
      />
      <motion.div
        initial="hidden"
        animate="show"
        variants={{
          hidden: {},
          show: { transition: { staggerChildren: 0.07, delayChildren: 0.15 } },
        }}
        className="flex flex-col gap-gap-md"
      >
        <Section title="Datos personales" icon={User}>
          <Field
            icon={User}
            label="Nombre"
            value={prefs.name}
            onChange={(v) => set("name", v)}
            maxLength={80}
            autoComplete="name"
          />
          {/* El correo de acceso vive en `neon_auth`, no en esta fila: editarlo
              aquí solo cambiaba el dato de contacto y dejaba a la persona
              creyendo que había cambiado su forma de entrar. Se enseña y se
              explica dónde se cambia de verdad. */}
          <Field
            icon={Mail}
            label="Correo electrónico"
            value={prefs.email}
            onChange={() => {}}
            type="email"
            readOnly
            autoComplete="email"
            hint={
              <>
                Es el correo de acceso y no se cambia desde aquí. Escríbenos a{" "}
                <a
                  href={`mailto:${SUPPORT_EMAIL}`}
                  className="font-semibold text-verde-700 underline underline-offset-2"
                >
                  {SUPPORT_EMAIL}
                </a>{" "}
                si necesitas cambiarlo.
              </>
            }
          />
          <Field
            icon={Phone}
            label="Teléfono"
            value={prefs.phone}
            onChange={(v) => set("phone", v)}
            type="tel"
            maxLength={30}
            autoComplete="tel"
          />
        </Section>

        <Section title="Zona donde te mueves" icon={MapPin}>
          <label className="flex flex-col gap-gap-xs">
            <span className="text-meta text-ink-soft/75">
              Selecciona tu provincia
            </span>
            <select
              value={
                CUBA_PROVINCES.some(
                  (province) => province.value === prefs.location,
                )
                  ? prefs.location
                  : ""
              }
              onChange={(event) => set("location", event.target.value)}
              className="h-12 w-full rounded-xl border border-ink/10 bg-sand px-3 text-small text-ink outline-none transition-colors focus:border-verde-400 focus:bg-white focus:ring-2 focus:ring-verde-400/20"
              aria-label="Provincia donde te mueves"
            >
              <option value="" disabled>
                Selecciona una provincia
              </option>
              {CUBA_PROVINCES.map((province) => (
                <option key={province.value} value={province.value}>
                  {province.label}
                </option>
              ))}
            </select>
            <span className="text-meta text-ink-soft/60">
              Si la ubicación automática falla, puedes elegirla manualmente.
            </span>
          </label>
          {prefs.location === "santiago" && (
            <p className="text-meta text-ink-soft/60">
              Ubicación antigua detectada: Santiago de Cuba. Selecciona la
              provincia para actualizarla.
            </p>
          )}
          {prefs.location === "varadero" && (
            <p className="text-meta text-ink-soft/60">
              Ubicación antigua detectada: Matanzas. Selecciona la provincia
              para actualizarla.
            </p>
          )}
        </Section>

        <Section title="Tu negocio" icon={Store}>
          <div className="grid grid-cols-2 gap-gap-sm">
            <EntryCard
              icon={Store}
              title={hasBusiness ? "Gestionar mi negocio" : "Registrar negocio"}
              description={
                hasBusiness
                  ? "Tu ficha, su estado y el acceso al panel."
                  : "Local permanente con ficha y horarios."
              }
              onClick={onRegisterBusiness}
            />
            <EntryCard
              icon={Megaphone}
              title="Registrar proyecto"
              description="Evento o actividad con fecha y reservas."
              onClick={onRegisterProject}
            />
          </div>
        </Section>

        <KynariEmpleosCard />
      </motion.div>
    </div>
  );
}

/** Las preferencias de descubrimiento, que viven en «Sobre mí» desde que esa
    sección recogió lo que antes estaba repartido por «Perfil». Se exporta para
    que el armazón de «Sobre mí» las pinte con el mismo estado que guarda.

    Van plegadas: son tres bloques de chips y, abiertos, empujaban la actividad
    —lo que se viene a mirar— muy por debajo. Se reutiliza el acordeón del
    formulario de negocio para no tener dos maneras de desplegar una sección. */
export function PreferenceSections({
  prefs,
  toggle,
}: {
  prefs: UserPreferences;
  toggle: TogglePreference;
}) {
  return (
    <FormSections>
      <FormSection
        title="Lugares que te gustan"
        icon={<Heart size={18} strokeWidth={1.8} />}
      >
        <div className="flex flex-wrap gap-gap-xs">
          {INTERESTS.map((it) => (
            <Chip
              key={it.value}
              selected={prefs.interests.includes(it.value)}
              onClick={() => toggle("interests", it.value)}
              label={it.label}
            />
          ))}
        </div>
      </FormSection>

      <FormSection
        title="Ambientes que buscas"
        icon={<Music size={18} strokeWidth={1.8} />}
      >
        <div className="flex flex-wrap gap-gap-xs">
          {MOODS.map((m) => (
            <Chip
              key={m.value}
              selected={prefs.moods.includes(m.value)}
              onClick={() => toggle("moods", m.value)}
              label={m.label}
            />
          ))}
        </div>
      </FormSection>

      <FormSection
        title="Monedas que prefieres"
        icon={<Wallet size={18} strokeWidth={1.8} />}
      >
        <div className="flex flex-wrap gap-gap-xs">
          {CURRENCY_OPTIONS.map((c) => (
            <Chip
              key={c.value}
              selected={prefs.currencies.includes(c.value)}
              onClick={() => toggle("currencies", c.value)}
              label={c.label}
            />
          ))}
        </div>
      </FormSection>

      <FormSection
        title="Formas de pago"
        icon={<CreditCard size={18} strokeWidth={1.8} />}
      >
        <div className="flex flex-wrap gap-gap-xs">
          {PAYMENT_OPTIONS.map((p) => (
            <Chip
              key={p.value}
              selected={prefs.currencies.includes(p.value)}
              onClick={() => toggle("currencies", p.value)}
              label={p.label}
            />
          ))}
        </div>
      </FormSection>
    </FormSections>
  );
}

/** Cabecera de identidad del perfil. No repite el título de la barra: reúne lo
    que la persona reconoce como suyo —nombre, correo, provincia y tipo de
    cuenta— y el estado real de su ficha. El porcentaje se calcula con campos
    que existen; no hay una métrica inventada detrás. */
function ProfileHero({
  prefs,
  role,
  onOpenPreferences,
}: {
  prefs: UserPreferences;
  role?: string | null;
  onOpenPreferences: () => void;
}) {
  const initial = prefs.name.trim().charAt(0).toUpperCase() || "L";
  const hasName = prefs.name.trim().length > 0 && prefs.name !== "Usuario";
  const hasPhone = prefs.phone.trim().length > 0;
  const hasLocation = prefs.location !== "otra";
  const hasPreferences =
    prefs.interests.length + prefs.moods.length + prefs.currencies.length > 0;

  const checks = [
    { label: "Nombre", done: hasName },
    { label: "Teléfono", done: hasPhone },
    { label: "Provincia", done: hasLocation },
    { label: "Preferencias", done: hasPreferences },
  ];
  const done = checks.filter((check) => check.done).length;
  const percent = Math.round((done / checks.length) * 100);
  const missing = checks
    .filter((check) => !check.done)
    .map((check) => check.label);
  const roleLabel = role ? ROLE_LABEL[role] : null;

  return (
    <section className="relative overflow-hidden rounded-3xl border border-verde-200 bg-white p-gap-md shadow-soft">
      <span
        aria-hidden
        className="pointer-events-none absolute -right-12 -top-16 size-40 rounded-full bg-verde-50"
      />
      <div className="relative flex items-start gap-gap-sm">
        <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-verde-950 font-lv-display text-[22px] font-bold text-white shadow-soft">
          {initial}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h2 className="min-w-0 truncate font-lv-display text-[20px] font-bold tracking-[-0.02em] text-ink">
              {prefs.name.trim() || "Tu perfil"}
            </h2>
            {roleLabel && (
              <span className="shrink-0 rounded-full border border-verde-200 bg-verde-50 px-[9px] py-[3px] font-lv-display text-[10px] font-semibold uppercase tracking-[0.12em] text-verde-700">
                {roleLabel}
              </span>
            )}
          </div>
          <p className="mt-1 truncate text-meta text-ink-soft/75">
            {prefs.email || "Correo de acceso no disponible"}
          </p>
          {hasLocation && (
            <p className="mt-1 flex items-center gap-[4px] text-meta text-ink-soft/75">
              <MapPin size={13} strokeWidth={1.8} aria-hidden />
              <span className="truncate">{locationLabel(prefs.location)}</span>
            </p>
          )}
        </div>
      </div>

      {percent < 100 && (
        <div className="relative mt-gap-sm rounded-xl border border-verde-100 bg-verde-50/60 p-gap-sm">
          <div className="flex items-center justify-between gap-gap-sm">
            <p className="font-lv-display text-meta font-semibold text-verde-800">
              Completa tu perfil
            </p>
            <span className="font-lv-display text-meta font-bold text-verde-700">
              {percent}%
            </span>
          </div>
          <div
            role="progressbar"
            aria-label="Perfil completado"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            className="mt-2 h-[6px] overflow-hidden rounded-full bg-verde-100"
          >
            <span
              className="block h-full rounded-full bg-verde-400 transition-[width] duration-500 ease-outquint"
              style={{ width: `${percent}%` }}
            />
          </div>
          {/* Sin `/80`: Tailwind compila `text-verde-800/80` como una clase
              aparte y la regla de tema oscuro solo alcanza `.text-verde-800`,
              así que quedaba verde oscuro sobre el verde oscuro del recuadro. */}
          <p className="mt-2 text-meta leading-snug text-verde-800">
            Te falta: {missing.join(", ")}.
          </p>
          {!hasPreferences && (
            <button
              type="button"
              onClick={onOpenPreferences}
              className="mt-2 inline-flex min-h-[36px] items-center gap-[4px] rounded-full border border-verde-200 bg-white px-3 font-lv-display text-meta font-semibold text-verde-700 transition-colors duration-300 hover:border-verde-300 hover:bg-verde-50"
            >
              Elegir preferencias
              <ArrowRight size={13} strokeWidth={2} aria-hidden />
            </button>
          )}
        </div>
      )}
    </section>
  );
}

/* Tarjeta compacta de entrada a un alta. Dos en fila, con la información justa
   para elegir: qué es y a dónde lleva. */
function EntryCard({
  icon: Icon,
  title,
  description,
  onClick,
}: {
  icon: typeof Store;
  title: string;
  description: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex min-h-[118px] flex-col items-start justify-between rounded-2xl border border-ink/10 bg-white p-gap-sm text-left text-ink shadow-soft transition duration-500 ease-outquint hover:border-verde-300 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-verde-400"
    >
      <span className="flex flex-col gap-gap-xs">
        <span className="grid size-8 place-items-center rounded-xl bg-verde-50 text-verde-700">
          <Icon size={17} strokeWidth={1.8} />
        </span>
        <span className="font-lv-display text-small font-semibold leading-tight">
          {title}
        </span>
        <span className="text-meta leading-snug text-ink-soft/75">
          {description}
        </span>
      </span>
      <span className="mt-gap-xs inline-flex items-center gap-[3px] text-meta font-semibold text-verde-700">
        Empezar
        <ArrowRight
          size={13}
          className="transition-transform duration-500 group-hover:translate-x-0.5"
        />
      </span>
    </button>
  );
}

/* Tarjeta de sección, igual que la del editor de la ficha de negocio. El
   título va en el eyebrow del sistema —10 px, mayúsculas, tracking ancho—
   porque el nombre de la sección es una etiqueta, no un titular. */
function Section({
  title,
  icon: Icon,
  children,
}: {
  title: string;
  icon: typeof MapPin;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-gap-md rounded-2xl border border-ink/5 bg-white p-gap-md shadow-soft">
      <h2 className="flex items-center gap-gap-xs font-lv-display text-[10px] font-semibold uppercase tracking-[0.22em] text-verde-600">
        <Icon size={14} strokeWidth={1.8} className="shrink-0" />
        {title}
      </h2>
      {children}
    </section>
  );
}

function Chip({
  selected,
  onClick,
  label,
}: {
  selected: boolean;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={cn(
        "inline-flex cursor-pointer select-none items-center gap-[6px] rounded-full border px-[14px] py-2 font-lv-display text-small font-medium transition duration-500 ease-outquint active:scale-[0.98]",
        selected
          ? "border-verde-400 bg-verde-400 text-verde-950 shadow-soft"
          : "border-ink/10 bg-white text-ink-soft/75 hover:border-verde-300 hover:bg-verde-50 hover:text-verde-600",
      )}
    >
      <span
        className={cn(
          "size-2 rounded-full transition-colors duration-500 ease-outquint",
          selected ? "bg-verde-950/50" : "bg-sand-deep",
        )}
      />
      {label}
    </button>
  );
}

/* El `label` envuelve al `input`: asociación implícita del propio HTML, sin
   `htmlFor` ni `id` que mantener. Antes el `Label` era un `<label>` suelto
   sin asociar, así que el campo no tenía nombre accesible. */
function Field({
  icon: Icon,
  label,
  value,
  onChange,
  type = "text",
  readOnly = false,
  maxLength,
  autoComplete,
  hint,
}: {
  icon: typeof User;
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  readOnly?: boolean;
  maxLength?: number;
  autoComplete?: string;
  hint?: React.ReactNode;
}) {
  return (
    <motion.label
      variants={{
        hidden: { opacity: 0, y: 14 },
        show: { opacity: 1, y: 0, transition: { duration: 0.4, ease: EASE } },
      }}
      className="flex flex-col gap-gap-xs"
    >
      <span className="font-lv-display text-meta text-ink-soft/75">
        {label}
      </span>
      <span className="flex items-center gap-gap-sm rounded-xl border border-ink/10 bg-white px-gap-sm py-[10px] transition-colors duration-500 ease-outquint focus-within:border-verde-400 focus-within:ring-2 focus-within:ring-verde-400/20">
        <Icon
          size={16}
          strokeWidth={1.8}
          className="shrink-0 text-ink-soft/75"
        />
        {/* `min-w-0`: un `<input>` es elemento de reemplazo y como ítem de flex
            no baja de su ancho intrínseco sin él. */}
        <input
          className={cn(
            "min-w-0 flex-1 bg-transparent text-small outline-none placeholder:text-ink-soft/75",
            readOnly ? "cursor-default text-ink-soft/75" : "text-ink",
          )}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          type={type}
          readOnly={readOnly}
          aria-readonly={readOnly || undefined}
          maxLength={maxLength}
          autoComplete={autoComplete}
        />
      </span>
      {hint && (
        <span className="text-meta leading-snug text-ink-soft/60">{hint}</span>
      )}
    </motion.label>
  );
}
