"use client";

import dynamic from "next/dynamic";
import { LoginButton } from "./login-button";

/**
 * El menú de cuenta de las cabeceras del landing, cargado después.
 *
 * `UserMenu` trae `motion` y la consulta de sesión, y en la portada casi todo
 * el que entra es invitado: no tiene por qué pagarlo en el primer JavaScript.
 * Mientras llega —y sin JavaScript— se pinta el mismo botón de entrar que el
 * menú enseña a un invitado, así que la esquina nunca queda vacía ni salta.
 */
export const UserMenuDiferido = dynamic(
  () => import("@/components/layout/user-menu").then((m) => m.UserMenu),
  {
    ssr: false,
    loading: () => <LoginButton className="min-h-11" />,
  },
);
