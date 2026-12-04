import { readFileSync, statSync } from "node:fs";
import path from "node:path";

export type VersionBuild = {
  /** `BUILD_ID` que genera Next en cada `next build`; `desarrollo` fuera de producción. */
  buildId: string;
  /** Fecha del build según la escritura de `.next/BUILD_ID`, o `null` si no se pudo leer. */
  builtAt: string | null;
  /** Commit con el que se construyó la imagen, si se pasó al build; si no, `null`. */
  commit: string | null;
  entorno: "produccion" | "desarrollo";
};

let cache: VersionBuild | null = null;

function leerCommit(): string | null {
  const commit = (process.env.GIT_COMMIT_SHA ?? process.env.GIT_COMMIT ?? "").trim();
  return commit || null;
}

/**
 * Identifica el build que está sirviendo la petición, para cruzar producción con
 * lo desplegado y no con lo que uno cree que desplegó.
 *
 * `BUILD_ID` se lee del `.next` que queda junto al servidor standalone, no de
 * `.git`: la imagen no lleva el repositorio (`.dockerignore` lo excluye). El
 * commit solo puede venir de `GIT_COMMIT_SHA`, que el `Dockerfile` recibe como
 * `--build-arg`; si no se pasó, queda `null` y el `buildId` sigue bastando para
 * distinguir un despliegue de otro.
 *
 * Se lee una vez por proceso: el archivo no cambia mientras corre el servidor.
 */
export function versionBuild(): VersionBuild {
  if (cache) return cache;

  const produccion = process.env.NODE_ENV === "production";
  if (!produccion) {
    cache = {
      buildId: "desarrollo",
      builtAt: null,
      commit: leerCommit(),
      entorno: "desarrollo",
    };
    return cache;
  }

  const ruta = path.join(process.cwd(), ".next", "BUILD_ID");
  try {
    const buildId = readFileSync(ruta, "utf8").trim();
    cache = {
      buildId: buildId || "desconocido",
      builtAt: statSync(ruta).mtime.toISOString(),
      commit: leerCommit(),
      entorno: "produccion",
    };
  } catch {
    cache = {
      buildId: "desconocido",
      builtAt: null,
      commit: leerCommit(),
      entorno: "produccion",
    };
  }

  return cache;
}
