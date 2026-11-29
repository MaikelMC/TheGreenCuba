"use client";

import Link from "next/link";
import { Search } from "lucide-react";
import { Logo } from "@/components/layout/logo";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { UserMenu } from "@/components/layout/user-menu";

/**
 * La cabecera de `/negocios`.
 *
 * Es la misma pastilla que la portada, pero para el otro público: a la
 * izquierda «La Verde · negocios» y a la derecha la vuelta al sitio de quien
 * busca —«Buscar sitios»— y el acceso. Una sola pantalla para dueños no
 * necesita menú desplegable: todo lo que importa está en la página.
 */
export function NegociosHeader() {
  return (
    <header className="fixed inset-x-0 top-0 z-50 px-gutter pt-[calc(0.75rem+env(safe-area-inset-top))] md:px-gutter-lg">
      <div className="landing-nav-surface mx-auto flex h-14 max-w-3xl items-center justify-between rounded-full border border-ink/10 bg-white/85 pl-4 pr-2 shadow-soft backdrop-blur-xl">
        <Link
          href="/"
          className="-my-[9px] flex min-w-0 items-center gap-2 py-[9px] font-lv-display text-[20px] font-bold tracking-[-0.02em] text-ink"
        >
          <Logo className="h-[26px] w-auto shrink-0" />
          <span translate="no" className="truncate">
            La Verde
          </span>
          <span className="rounded-full border border-ink/10 bg-sand px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-soft/70">
            negocios
          </span>
        </Link>

        <div className="flex items-center gap-gap-md">
          <Link
            href="/"
            className="hidden min-h-11 items-center gap-1.5 text-[15px] text-ink-soft/70 transition-colors duration-300 hover:text-ink sm:inline-flex"
          >
            <Search size={15} aria-hidden />
            Buscar sitios
          </Link>
          <ThemeToggle className="size-11 border-ink/10 bg-white text-ink shadow-none hover:bg-verde-50" />
          <UserMenu />
        </div>
      </div>
    </header>
  );
}
