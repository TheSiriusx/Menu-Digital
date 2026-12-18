"use server";

import { cookies } from "next/headers";

export async function guardarTemaSuperadmin(datos: FormData) {
  const tema = datos.get("tema");
  if (tema !== "claro" && tema !== "sistema") return;

  const preferencias = await cookies();
  preferencias.set("pidelo-tema-superadmin", tema, {
    path: "/superadmin",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
  });
}
