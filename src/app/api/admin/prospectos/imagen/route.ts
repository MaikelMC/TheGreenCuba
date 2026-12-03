import { NextRequest, NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/admin-server";
import { uploadErrorResponse, uploadImage } from "@/lib/storage/upload";

/**
 * Sube la imagen de referencia de un prospecto.
 *
 * Igual que el flyer de una publicación: devuelve la URL y **no escribe nada**
 * en la base. La guarda el alta o la edición del prospecto, que solo acepta
 * URLs de este bucket bajo `prospectos/`. Si nadie guarda, queda un objeto
 * huérfano, el mismo coste aceptado en las publicaciones.
 */
export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  if (!(await isAdminRequest(req))) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const upload = await uploadImage(req, "prospectos/", { optimize: true });
  if (!upload.ok) return uploadErrorResponse(upload);

  return NextResponse.json({ url: upload.url }, { status: 201 });
}
