"use client";

import { UserMenu } from "@/components/layout/user-menu";
import { BotonVolver } from "@/components/layout/boton-volver";
import { NotificationsView } from "@/components/profile/notifications-view";

export default function NotificationsPage() {
  return (
    <main className="relative min-h-dvh bg-sand font-lv text-ink">
      <header className="safe-top sticky top-0 z-20 flex h-header items-center gap-2 border-b border-ink/5 bg-sand-warm/90 px-3 backdrop-blur-[16px] sm:gap-gap-sm sm:px-gap-md">
        <BotonVolver className="size-11" label="Volver atrás" />
        <h1 className="truncate font-lv-display text-[18px] font-bold tracking-[-0.02em] text-ink">
          Notificaciones
        </h1>
        <div className="min-w-0 flex-1" />
        <UserMenu />
      </header>
      <NotificationsView />
    </main>
  );
}
