import type { Metadata } from "next";
import { cookies } from "next/headers";
import { MarcoSuperadmin } from "@/components/superadmin/marco";
import { obtenerSesion } from "@/lib/admin";

export const metadata: Metadata = { title: "Super admin", robots: { index: false, follow: false } };

// Solo el marco. Cada página y cada acción comprueban el rol por su cuenta.
export default async function SuperadminLayout({ children }: { children: React.ReactNode }) {
  const { supabase, rol } = await obtenerSesion();
  if (rol !== "superadmin") return <div className="flex flex-1 flex-col bg-surface-100 px-4">{children}</div>;

  const [{ count }, preferencias] = await Promise.all([
    supabase.from("negocios").select("id", { count: "exact", head: true }),
    cookies(),
  ]);
  const temaClaro = preferencias.get("pidelo-tema-superadmin")?.value === "claro";
  return <MarcoSuperadmin locales={count ?? 0} temaClaro={temaClaro}>{children}</MarcoSuperadmin>;
}
