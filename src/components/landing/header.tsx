"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Logo } from "@/components/layout/logo";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { UserMenu } from "@/components/layout/user-menu";
import { cn } from "@/lib/utils";

/**
 * La cabecera de la portada para quien busca: el camino de vuelta al catálogo y
 * la puerta de los dueños. Los planes se mudaron a `/negocios`, que es donde
 * alguien decide pagar; aquí solo estorbarían a quien viene a encontrar un sitio.
 */
const NAV_LINKS = [
  { href: "/lugares", label: "Lugares" },
  { href: "/ranking", label: "Top del mes" },
  { href: "/negocios", label: "Para negocios" },
];

export function Header() {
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
    <header
      onFocusCapture={() => setVisible(true)}
      className={cn(
        "fixed inset-x-0 top-0 z-50 px-gutter pt-[calc(0.75rem+env(safe-area-inset-top))] transition-transform duration-300 ease-outquint md:px-gutter-lg",
        visible ? "translate-y-0" : "-translate-y-[140%]",
      )}
    >
      <div className="landing-nav-surface mx-auto flex h-14 max-w-3xl items-center justify-between rounded-full border border-ink/10 bg-white/85 pl-4 pr-2 shadow-soft backdrop-blur-xl">
        {/* El relleno de 9 px y su margen negativo le dan 44 px de alto real
            sin mover ni un píxel el logo: el texto ya medía lo suyo, pero el
            icono solo, en móvil, se quedaba en 26 px de objetivo táctil. */}
        <Link
          href="/"
          className="-my-[9px] flex min-w-0 items-center gap-2 py-[9px] font-lv-display text-[20px] font-bold tracking-[-0.02em] text-ink"
        >
          <Logo className="h-[26px] w-auto shrink-0" />
          {/* En pantallas estrechas el nombre cede antes que el menú: con el
              texto agrandado por el sistema, el botón de secciones es lo que
              quedaba fuera de la pantalla. */}
          <span translate="no" className="truncate">
            La Verde
          </span>
        </Link>

        <nav className="hidden items-center gap-gap-xl sm:flex">
          {NAV_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href} data-evento={link.href === "/negocios" ? "landing_negocios_click" : undefined} data-meta-origen="cabecera"
              className="landing-nav-link inline-flex min-h-11 items-center text-[15px] text-ink-soft/70 transition-colors duration-300 hover:text-ink"
            >
              {link.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-gap-md">
          <ThemeToggle className="size-11 border-ink/10 bg-white text-ink shadow-none hover:bg-verde-50" />

          {/* La esquina la resuelve `UserMenu`, el mismo componente del mapa:
              sin sesión pinta «Iniciar sesión» y con sesión, el avatar con las
              secciones. Antes esto era un enlace fijo a `/login`, así que a
              quien ya había entrado se le seguía ofreciendo entrar. */}
          <UserMenu />

          <Sheet>
            <SheetTrigger asChild>
              <button
                className="grid size-11 place-items-center rounded-full text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-verde-500/70 sm:hidden"
                aria-label="Abrir menú"
              >
                <svg
                  aria-hidden
                  width="22"
                  height="22"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                >
                  <path d="M4 7h16M4 12h16M4 17h16" />
                </svg>
              </button>
            </SheetTrigger>
            <SheetContent side="right" className="w-[300px] p-6 sm:hidden">
              <SheetHeader className="text-left">
                <SheetTitle>La Verde</SheetTitle>
              </SheetHeader>
              <nav className="mt-6 flex flex-col gap-gap-md">
                {NAV_LINKS.map((link) => (
                  <SheetClose key={link.href} asChild>
                    <a
                      href={link.href} data-evento={link.href === "/negocios" ? "landing_negocios_click" : undefined} data-meta-origen="cabecera"
                      className="landing-mobile-nav-link flex min-h-11 items-center text-[17px] font-medium text-ink transition-colors hover:text-verde-700"
                    >
                      {link.label}
                    </a>
                  </SheetClose>
                ))}
                {/* El acceso ya vive en la pastilla de la barra, que también
                    se ve en móvil. Repetirlo aquí era la vía por la que alguien
                    con sesión volvía a ver «Iniciar sesión». */}
              </nav>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
