"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  Clock3,
  KeyRound,
  Link2,
  Pencil,
  Search,
  Shield,
  Trash2,
  UserRound,
} from "lucide-react";
import { toast } from "sonner";
import type { Role } from "@/lib/session";

interface AdminUser {
  id: string;
  email: string;
  name: string | null;
  role: Role;
  locationCity: string | null;
  onboardingCompleted: boolean;
  createdAt: string;
  authUserId: string | null;
  /** Null mientras no sea afiliado: tener código **es** estar activado. */
  referralCode: string | null;
  negocio: { id: string; nombre: string } | null;
}

interface AdminResumen {
  id: string;
  email: string;
  name: string | null;
}

const ROLE_LABELS: Record<Role, string> = {
  user: "Usuario",
  owner: "Negocio",
  admin: "Administrador",
};

const RELATIVO = new Intl.RelativeTimeFormat("es", { numeric: "auto" });

/** Cuánto lleva la cuenta en La Verde, a partir de su fecha de alta. */
function antiguedadDe(iso: string): { texto: string; titulo: string } {
  const fecha = new Date(iso);
  if (Number.isNaN(fecha.getTime())) return { texto: "Sin fecha", titulo: "" };

  const dias = Math.floor((Date.now() - fecha.getTime()) / 86_400_000);
  const titulo = `Registrado el ${fecha.toLocaleDateString("es-CU", {
    day: "numeric",
    month: "long",
    year: "numeric",
  })}`;

  if (dias <= 0) return { texto: "Hoy", titulo };
  if (dias < 30) return { texto: RELATIVO.format(-dias, "day"), titulo };

  const meses = Math.floor(dias / 30);
  if (meses < 12) return { texto: RELATIVO.format(-meses, "month"), titulo };

  return { texto: RELATIVO.format(-Math.floor(dias / 365), "year"), titulo };
}

/** El badge de antigüedad de la tarjeta del usuario. */
function BadgeAntiguedad({ createdAt }: { createdAt: string }) {
  const { texto, titulo } = antiguedadDe(createdAt);
  return (
    <span
      title={titulo}
      className="inline-flex items-center gap-1 rounded-full border border-ink/10 bg-sand px-2 py-[2px] text-[11px] font-semibold text-ink-soft/75"
    >
      <Clock3 size={11} strokeWidth={2} />
      {texto}
    </span>
  );
}

export default function AdminUsersPage() {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [admins, setAdmins] = useState<AdminResumen[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState("");
  const [antiguedad, setAntiguedad] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState("");
  const [draftCity, setDraftCity] = useState("");
  const [resettingId, setResettingId] = useState<string | null>(null);
  const [draftPassword, setDraftPassword] = useState("");
  const [draftPasswordConfirmation, setDraftPasswordConfirmation] =
    useState("");

  async function loadUsers(
    pagina = page,
    busqueda = query,
    edad = antiguedad,
  ) {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        page: String(pagina),
        perPage: "25",
        ...(busqueda.trim() ? { q: busqueda.trim() } : {}),
        ...(edad ? { antiguedad: edad } : {}),
      });
      const response = await fetch(`/api/admin/users?${params.toString()}`);
      const data = (await response.json()) as {
        users?: AdminUser[];
        total?: number;
        admins?: AdminResumen[];
        error?: string;
      };
      if (!response.ok)
        throw new Error(data.error ?? "No se pudieron cargar los usuarios.");
      setUsers(data.users ?? []);
      setTotal(data.total ?? 0);
      setAdmins(data.admins ?? []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "No se pudieron cargar los usuarios.",
      );
    } finally {
      setLoading(false);
    }
  }

  /* El buscador global enlaza aquí con ?q= cuando la persona no tiene negocio:
     la lista se abre ya filtrada por su correo. */
  useEffect(() => {
    const inicial = new URLSearchParams(window.location.search).get("q");
    if (inicial?.trim()) setQuery(inicial.trim());
  }, []);

  /* La búsqueda y la página viajan al servidor: no se descarga la lista entera
     para filtrarla en el navegador. */
  useEffect(() => {
    const timer = setTimeout(() => {
      setPage(1);
      void loadUsers(1, query, antiguedad);
    }, 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, antiguedad]);

  const filteredUsers = users;

  async function removeAdmin(admin: AdminResumen) {
    const response = await fetch("/api/admin/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: admin.id, role: "user" }),
    });
    const data = (await response.json()) as { error?: string };
    if (!response.ok) {
      toast.error(data.error ?? "No se pudo quitar el rol de administrador.");
      return;
    }
    toast.success(`Se quitó el rol de administrador a ${admin.email}.`);
    void loadUsers();
  }

  async function changeRole(user: AdminUser, role: Role) {
    if (role === user.role) return;
    const response = await fetch("/api/admin/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: user.id, role }),
    });
    const data = (await response.json()) as {
      user?: AdminUser;
      error?: string;
    };
    if (!response.ok || !data.user) {
      setError(data.error ?? "No se pudo actualizar el rol.");
      toast.error(data.error ?? "No se pudo actualizar el rol.");
      return;
    }
    setUsers((current) =>
      current.map((item) => (item.id === user.id ? data.user! : item)),
    );
    toast.success(
      `El rol de ${user.email} se actualizó a ${ROLE_LABELS[role]}.`,
    );
  }

  async function toggleAffiliate(user: AdminUser) {
    const enabling = !user.referralCode;
    const response = await fetch("/api/admin/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: user.id, affiliate: enabling }),
    });
    const data = (await response.json()) as {
      user?: AdminUser;
      error?: string;
    };
    if (!response.ok || !data.user) {
      setError(data.error ?? "No se pudo cambiar el programa de afiliados.");
      toast.error(data.error ?? "No se pudo cambiar el programa de afiliados.");
      return;
    }
    setUsers((current) =>
      current.map((item) => (item.id === user.id ? data.user! : item)),
    );
    /* Desactivar no se puede decir sin decir lo que implica: el código se va con
       la desactivación y el enlace que esa persona ya repartió deja de atribuir.
       Reactivar emite uno nuevo, así que el que tenía no vuelve. */
    toast.success(
      enabling
        ? `${user.email} ya es afiliado. Su enlace está en «Enlaces».`
        : `${user.email} deja de ser afiliado. Su enlace ya no vale.`,
    );
  }

  function startEditing(user: AdminUser) {
    setEditingId(user.id);
    setDraftName(user.name ?? "");
    setDraftCity(user.locationCity ?? "");
    setError(null);
  }

  async function saveProfile(user: AdminUser) {
    const response = await fetch("/api/admin/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: user.id,
        name: draftName,
        locationCity: draftCity,
      }),
    });
    const data = (await response.json()) as {
      user?: AdminUser;
      error?: string;
    };
    if (!response.ok || !data.user) {
      setError(data.error ?? "No se pudo guardar el perfil.");
      toast.error(data.error ?? "No se pudo guardar el perfil.");
      return;
    }
    setUsers((current) =>
      current.map((item) => (item.id === user.id ? data.user! : item)),
    );
    setEditingId(null);
    toast.success(`Se guardó el perfil de ${user.email}.`);
  }

  async function resetPassword(user: AdminUser) {
    if (draftPassword !== draftPasswordConfirmation) {
      setError("Las contraseñas no coinciden.");
      return;
    }
    const response = await fetch("/api/admin/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: user.id, newPassword: draftPassword }),
    });
    const data = (await response.json()) as { error?: string };
    if (!response.ok) {
      setError(data.error ?? "No se pudo cambiar la contraseña.");
      toast.error(data.error ?? "No se pudo cambiar la contraseña.");
      return;
    }
    setError(`Contraseña actualizada para ${user.email}.`);
    toast.success(`Contraseña actualizada para ${user.email}.`);
    setDraftPassword("");
    setDraftPasswordConfirmation("");
    setResettingId(null);
  }

  async function removeUser(user: AdminUser) {
    const confirmed = window.confirm(
      `Eliminar el perfil de ${user.email}? Se borraran tambien sus guardados, resenas e historial en La Verde.`,
    );
    if (!confirmed) return;

    const response = await fetch("/api/admin/users", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: user.id }),
    });
    const data = (await response.json()) as { error?: string };
    if (!response.ok) {
      setError(data.error ?? "No se pudo eliminar el perfil.");
      return;
    }
    setUsers((current) => current.filter((item) => item.id !== user.id));
  }

  return (
    <div className="flex flex-col gap-gap-md">
      <header className="flex flex-wrap items-end justify-between gap-gap-sm">
        <div>
          <p className="font-lv-display text-[10px] font-semibold uppercase tracking-[0.22em] text-verde-600">
            Administracion
          </p>
          <h1 className="font-lv-display text-h2 font-bold text-ink">
            Usuarios
          </h1>
          <p className="mt-1 text-small text-ink-soft/75">
            Cuentas de acceso y sus perfiles en la aplicación.
          </p>
        </div>
        <span className="rounded-full border border-verde-200 bg-verde-50 px-3 py-1 font-lv-display text-meta font-semibold text-verde-700">
          {total} usuarios
        </span>
      </header>

      {admins.length > 1 ? (
        <section className="rounded-2xl border border-amber-200 bg-amber-50 p-gap-sm text-amber-800">
          <p className="font-lv-display text-small font-semibold">
            Hay {admins.length} cuentas con rol de administrador
          </p>
          <p className="mt-1 text-meta">
            Revisa que todas deban tenerlo. No se puede quitar el rol a la última
            cuenta ni a la tuya propia.
          </p>
          <ul className="mt-2 flex flex-col gap-1">
            {admins.map((admin) => (
              <li
                key={admin.id}
                className="flex min-h-11 flex-wrap items-center justify-between gap-2 rounded-xl bg-white/60 px-3"
              >
                <span className="text-meta">
                  {admin.name || "Sin nombre"} · {admin.email}
                </span>
                <button
                  type="button"
                  onClick={() => void removeAdmin(admin)}
                  className="min-h-9 rounded-full border border-amber-300 px-3 text-meta font-semibold hover:bg-amber-100"
                >
                  Quitar admin
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="flex flex-wrap items-center gap-gap-sm">
        <div className="flex min-w-0 flex-1 items-center gap-gap-sm rounded-2xl border border-ink/10 bg-white px-gap-sm py-2 transition-colors duration-500 ease-outquint focus-within:border-verde-400 focus-within:ring-2 focus-within:ring-verde-400/20">
          <Search size={17} className="shrink-0 text-ink-soft/75" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            aria-label="Buscar usuarios por nombre, correo o rol"
            placeholder="Buscar por nombre, correo o rol"
            className="min-w-0 flex-1 bg-transparent text-small text-ink outline-none placeholder:text-ink-soft/70"
          />
        </div>
        <label className="flex items-center gap-2 text-meta text-ink-soft/75">
          <Clock3 size={15} className="shrink-0 text-ink-soft/60" />
          <select
            value={antiguedad}
            onChange={(event) => setAntiguedad(event.target.value)}
            aria-label="Filtrar usuarios por antigüedad"
            className="h-11 cursor-pointer rounded-full border border-ink/10 bg-white px-3 font-lv-display text-meta font-semibold text-ink outline-none transition-colors duration-500 ease-outquint focus-visible:border-verde-400 focus-visible:ring-2 focus-visible:ring-verde-400/20 sm:h-9"
          >
            <option value="">Cualquier antigüedad</option>
            <option value="7d">Últimos 7 días</option>
            <option value="30d">Últimos 30 días</option>
            <option value="90d">Últimos 3 meses</option>
            <option value="1a">Último año</option>
            <option value="mas-de-1a">Más de un año</option>
          </select>
        </label>
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-xl border border-destructive/20 bg-destructive/5 px-gap-sm py-gap-xs text-meta text-destructive"
        >
          {error}
        </p>
      )}

      <section className="overflow-hidden rounded-2xl border border-ink/5 bg-white">
        {loading ? (
          <p className="p-gap-lg text-small text-ink-soft/75">
            Cargando usuarios…
          </p>
        ) : filteredUsers.length === 0 ? (
          <p className="p-gap-lg text-small text-ink-soft/75">
            No hay usuarios que coincidan.
          </p>
        ) : (
          <div className="divide-y divide-ink/5">
            {filteredUsers.map((user) => (
              <article
                key={user.id}
                className="flex flex-wrap items-center gap-gap-sm p-gap-md"
              >
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-verde-50 text-verde-700">
                  <UserRound size={18} strokeWidth={1.8} />
                </span>
                <div className="min-w-[180px] flex-1">
                  {editingId === user.id ? (
                    <div className="flex flex-wrap gap-2">
                      <input
                        value={draftName}
                        onChange={(event) => setDraftName(event.target.value)}
                        placeholder="Nombre"
                        className="h-11 rounded-lg border border-ink/10 px-2 text-small sm:h-9"
                      />
                      <input
                        value={draftCity}
                        onChange={(event) => setDraftCity(event.target.value)}
                        placeholder="Ciudad"
                        className="h-11 rounded-lg border border-ink/10 px-2 text-small sm:h-9"
                      />
                      <button
                        type="button"
                        onClick={() => void saveProfile(user)}
                        className="h-11 rounded-lg bg-verde-600 px-3 text-meta font-semibold text-white sm:h-9"
                      >
                        Guardar
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="h-11 rounded-lg border border-ink/10 px-3 text-meta sm:h-9"
                      >
                        Cancelar
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-lv-display text-small font-semibold text-ink">
                          {user.name || "Sin nombre"}
                        </span>
                        <BadgeAntiguedad createdAt={user.createdAt} />
                      </div>
                      <div className="text-meta text-ink-soft/75">
                        {user.email}
                      </div>
                      <div className="mt-1 text-meta text-ink-soft/60">
                        {user.locationCity || "Sin ubicación"} ·{" "}
                        {user.onboardingCompleted
                          ? "Onboarding completo"
                          : "Onboarding pendiente"}
                        {user.negocio ? (
                          <>
                            {" · "}
                            <Link
                              href={`/admin/negocios/${user.negocio.id}/editar`}
                              className="font-semibold text-verde-700 underline-offset-2 hover:underline"
                            >
                              {user.negocio.nombre}
                            </Link>
                          </>
                        ) : null}
                        {user.referralCode && (
                          <>
                            {" · "}
                            <span className="font-semibold text-verde-700">
                              Afiliado: {user.referralCode}
                            </span>
                          </>
                        )}
                      </div>
                    </>
                  )}
                </div>
                <div className="flex items-center gap-gap-xs">
                  <Shield size={15} className="text-verde-600" />
                  <select
                    value={user.role}
                    onChange={(event) =>
                      void changeRole(user, event.target.value as Role)
                    }
                    className="h-11 rounded-full border border-ink/10 bg-sand px-3 text-meta font-semibold text-ink outline-none focus-visible:border-verde-400 focus-visible:ring-2 focus-visible:ring-verde-400/20 sm:h-9"
                    aria-label={`Rol de ${user.email}`}
                  >
                    {(Object.keys(ROLE_LABELS) as Role[]).map((role) => (
                      <option key={role} value={role}>
                        {ROLE_LABELS[role]}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex items-center gap-gap-xs">
                  <button
                    type="button"
                    onClick={() => void toggleAffiliate(user)}
                    aria-pressed={Boolean(user.referralCode)}
                    className={`grid size-11 place-items-center rounded-full border transition-colors sm:size-9 ${user.referralCode ? "border-verde-200 bg-verde-50 text-verde-700 hover:bg-verde-100" : "border-ink/10 text-ink-soft hover:bg-sand"}`}
                    aria-label={`${user.referralCode ? "Desactivar" : "Activar"} el programa de afiliados de ${user.email}`}
                    title={
                      user.referralCode
                        ? "Quitar del programa de afiliados"
                        : "Activar el programa de afiliados"
                    }
                  >
                    <Link2 size={16} strokeWidth={1.8} />
                  </button>
                  <button
                    type="button"
                    onClick={() => startEditing(user)}
                    className="grid size-11 place-items-center rounded-full border border-ink/10 text-ink-soft transition-colors hover:bg-sand sm:size-9"
                    aria-label={`Editar perfil de ${user.email}`}
                    title="Editar perfil"
                  >
                    <Pencil size={16} strokeWidth={1.8} />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setResettingId(user.id);
                      setDraftPassword("");
                      setDraftPasswordConfirmation("");
                      setError(null);
                    }}
                    className="grid size-11 place-items-center rounded-full border border-ink/10 text-ink-soft transition-colors hover:bg-sand sm:size-9"
                    aria-label={`Cambiar contraseña de ${user.email}`}
                    title="Cambiar contraseña"
                  >
                    <KeyRound size={16} strokeWidth={1.8} />
                  </button>
                  <button
                    type="button"
                    onClick={() => void removeUser(user)}
                    className="grid size-11 place-items-center rounded-full border border-destructive/20 text-destructive transition-colors hover:bg-destructive/5 sm:size-9"
                    aria-label={`Eliminar perfil de ${user.email}`}
                    title="Eliminar perfil"
                  >
                    <Trash2 size={16} strokeWidth={1.8} />
                  </button>
                </div>
                {resettingId === user.id && (
                  <div className="basis-full flex flex-wrap items-end gap-2 border-t border-ink/5 pt-3">
                    <label className="flex flex-col gap-1 text-meta text-ink-soft">
                      Nueva contraseña
                      <input
                        type="password"
                        value={draftPassword}
                        onChange={(event) =>
                          setDraftPassword(event.target.value)
                        }
                        minLength={8}
                        autoComplete="new-password"
                        className="h-11 rounded-lg border border-ink/10 px-2 text-small text-ink sm:h-9"
                      />
                    </label>
                    <label className="flex flex-col gap-1 text-meta text-ink-soft">
                      Repetir contraseña
                      <input
                        type="password"
                        value={draftPasswordConfirmation}
                        onChange={(event) =>
                          setDraftPasswordConfirmation(event.target.value)
                        }
                        minLength={8}
                        autoComplete="new-password"
                        className="h-11 rounded-lg border border-ink/10 px-2 text-small text-ink sm:h-9"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => void resetPassword(user)}
                      className="h-11 rounded-lg bg-verde-600 px-3 text-meta font-semibold text-white sm:h-9"
                    >
                      Aplicar
                    </button>
                    <button
                      type="button"
                      onClick={() => setResettingId(null)}
                      className="h-11 rounded-lg border border-ink/10 px-3 text-meta sm:h-9"
                    >
                      Cancelar
                    </button>
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </section>

      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          disabled={page <= 1 || loading}
          onClick={() => {
            const siguiente = page - 1;
            setPage(siguiente);
            void loadUsers(siguiente, query, antiguedad);
          }}
          className="inline-flex h-11 items-center rounded-full border border-ink/10 px-4 text-small font-semibold disabled:opacity-40"
        >
          Anterior
        </button>
        <span className="text-meta text-ink-soft/75">
          Página {page} de {Math.max(1, Math.ceil(total / 25))}
        </span>
        <button
          type="button"
          disabled={page >= Math.ceil(total / 25) || loading}
          onClick={() => {
            const siguiente = page + 1;
            setPage(siguiente);
            void loadUsers(siguiente, query, antiguedad);
          }}
          className="inline-flex h-11 items-center rounded-full border border-ink/10 px-4 text-small font-semibold disabled:opacity-40"
        >
          Siguiente
        </button>
      </div>

      <p className="text-meta text-ink-soft/60">
        Eliminar aquí borra el perfil, sus datos de La Verde y la cuenta de
        acceso con su contraseña.
      </p>
    </div>
  );
}
