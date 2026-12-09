import { cache } from "react";

import { getAppUser } from "@/lib/auth/user";

/**
 * La sesión de `/estados`, una sola vez por petición.
 *
 * El layout comprueba que haya sesión y la página vuelve a pedirla para saber a
 * qué negocios entra. Sin `cache()` eso son dos lecturas de identidad y dos
 * consultas a `users` en la misma visita. `cache()` vive lo que dura el render,
 * no más: no hay riesgo de servir el usuario de otra persona.
 */
export const usuarioDeEstados = cache(getAppUser);
