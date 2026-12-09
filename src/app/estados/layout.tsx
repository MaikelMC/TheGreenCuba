import type { Metadata } from "next";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";

import { getAppUser } from "@/lib/auth/user";

/**
 * Puerta de `/estados`.
 *
 * Igual que `/business`: la sesión se comprueba aquí, donde ya se consulta la
 * base, y no en el proxy. El permiso concreto y el interruptor del negocio se
 * resuelven en la página, que es quien sabe de qué negocio se trata.
 *
 * El segmento es dinámico desde el primer momento: sin esta línea el build
 * intenta prerenderizarlo, el layout lee cookies y Next lanza su señal de
 * «esto es dinámico» que el SDK de autenticación registra como un error de
 * validación de cookie que no ocurrió.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Estados de WhatsApp",
  description:
    "Crea un estado vertical con tu marca para compartir en WhatsApp.",
  robots: { index: false, follow: false },
};

export default async function EstadosLayout({
  children,
}: {
  children: ReactNode;
}) {
  const user = await getAppUser();
  if (!user) redirect("/login?next=/estados");

  return <>{children}</>;
}
