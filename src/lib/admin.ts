import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { crearClienteServidor } from "@/lib/supabase/server";
import { estadoMfa } from "@/lib/mfa";
import { ErrorValidacion, leerId } from "@/lib/validacion";
import type { Negocio } from "@/types/menu";
import type { CategoriaPanel, ProductoPanel } from "@/types/panel";

export type Rol = "dueno" | "superadmin";

// Sesión del panel. Se llama en cada página y en cada acción: el proxy y el layout NO bastan.
// `cache` evita repetir las consultas dentro de una misma petición.
export const obtenerSesion = cache(async () => {
  const supabase = await crearClienteServidor();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { supabase, user: null, negocioId: null, rol: null as Rol | null };

  const { data: perfil } = await supabase
    .from("perfiles")
    .select("negocio_id, rol")
    .eq("id", user.id)
    .maybeSingle();

  return {
    supabase,
    user,
    negocioId: (perfil?.negocio_id as string | null) ?? null,
    rol: (perfil?.rol as Rol | undefined) ?? null,
  };
});

// Cualquier usuario con sesión (p. ej. para cambiar su propia contraseña).
export async function requerirUsuario() {
  const { supabase, user } = await obtenerSesion();
  if (!user) redirect("/login");
  return supabase;
}

// Páginas del dueño (/admin). El super admin no tiene un local propio: va a su panel.
export async function requerirDueno() {
  const { supabase, user, negocioId, rol } = await obtenerSesion();
  if (!user) redirect("/login");
  if (rol === "superadmin") redirect("/superadmin");
  if (!negocioId) redirect("/admin/sin-cuenta");
  return { supabase, user, negocioId };
}

// Super admin con sesión iniciada, SIN exigir el segundo factor. Solo para las pantallas de MFA
// (inscribirse), que si no se cerrarían la puerta a sí mismas.
export async function requerirSuperadminSinMfa() {
  const { supabase, user, rol } = await obtenerSesion();
  if (!user) redirect("/login");
  if (rol !== "superadmin") redirect("/admin");
  return { supabase, user };
}

// Páginas y acciones del super admin (/superadmin): además de ser super admin, la sesión debe haber
// verificado el segundo factor (aal2). Sin factor inscrito lo lleva a inscribirse; con factor, a verificar.
export async function requerirSuperadmin() {
  const sesion = await requerirSuperadminSinMfa();
  const mfa = await estadoMfa();
  if (mfa.nivel !== "aal2") redirect(mfa.tieneFactor ? "/login/verificar" : "/superadmin/mfa");
  return sesion;
}

// Acciones de edición del panel. El local sale SIEMPRE del perfil del dueño (se ignora lo que
// llegue en el formulario). Solo el super admin elige el local, con el campo oculto "negocio";
// aun así la base de datos (RLS) es la que decide qué filas se pueden tocar.
export async function requerirNegocio(datos: FormData) {
  const { supabase, user, negocioId, rol } = await obtenerSesion();
  if (!user) redirect("/login");
  if (rol === "superadmin") {
    const mfa = await estadoMfa();
    if (mfa.nivel !== "aal2") redirect(mfa.tieneFactor ? "/login/verificar" : "/superadmin/mfa");
    return { supabase, negocioId: leerId(datos, "negocio") };
  }
  if (!negocioId) redirect("/admin/sin-cuenta");
  return { supabase, negocioId };
}

// Local por su enlace, para las páginas /superadmin/locales/[slug].
export const cargarLocalPorSlug = cache(async (slug: string) => {
  const { supabase } = await requerirSuperadmin();
  const { data } = await supabase
    .from("negocios")
    .select("id, slug, nombre, tipo, logo_url, activo")
    .eq("slug", slug)
    .maybeSingle();
  if (!data) notFound();
  return data as { id: string; slug: string; nombre: string; tipo: string; logo_url: string | null; activo: boolean };
});

const COLUMNAS_NEGOCIO =
  "id, slug, nombre, descripcion, tipo, logo_url, portada_url, color, telefono_whatsapp, horario, tasa_bs, tasa_modo, tasa_bcv_fecha, activo";

export type Panel = { negocio: Negocio & { tasa_modo: "manual" | "bcv"; tasa_bcv_fecha: string | null }; categorias: CategoriaPanel[]; productos: ProductoPanel[] };

// Lee el panel de UN local. Quien llama ya comprobó la sesión y eligió el local.
export async function cargarPanel(negocioId: string): Promise<Panel> {
  const supabase = await crearClienteServidor();

  // Se filtra por negocio_id además de RLS: las políticas de lectura pública también
  // dejan ver, a cualquier usuario, el catálogo activo de otros locales.
  const [negocio, categorias, productos] = await Promise.all([
    supabase.from("negocios").select(COLUMNAS_NEGOCIO).eq("id", negocioId).single(),
    supabase
      .from("categorias")
      .select("id, nombre, orden, activa")
      .eq("negocio_id", negocioId)
      .order("orden")
      .order("id"),
    supabase
      .from("productos")
      .select("id, categoria_id, nombre, descripcion, precio_usd, disponible, foto_url, orden, stock")
      .eq("negocio_id", negocioId)
      .order("orden")
      .order("id"),
  ]);

  if (negocio.error) throw new Error(`No se pudo leer el negocio: ${negocio.error.message}`);
  if (categorias.error) throw new Error(`No se pudieron leer las categorías: ${categorias.error.message}`);
  if (productos.error) throw new Error(`No se pudieron leer los productos: ${productos.error.message}`);

  return {
    negocio: { ...(negocio.data as Panel["negocio"]), tasa_bs: Number(negocio.data.tasa_bs) },
    categorias: categorias.data as CategoriaPanel[],
    productos: (productos.data as ProductoPanel[]).map((p) => ({ ...p, precio_usd: Number(p.precio_usd), stock: p.stock === null ? null : Number(p.stock) })),
  };
}

export async function cargarPanelDueno(): Promise<Panel> {
  const { negocioId } = await requerirDueno();
  return cargarPanel(negocioId);
}

// Contraseña nueva desde un formulario (campos «clave» y «repetir»). La usan el panel (Mi cuenta) y la
// recuperación por correo (/login/nueva-clave), para que las reglas y los mensajes sean los mismos.
export async function guardarClaveNueva(supabase: Awaited<ReturnType<typeof crearClienteServidor>>, datos: FormData) {
  const clave = String(datos.get("clave") ?? "");
  const repetir = String(datos.get("repetir") ?? "");
  if (clave.length < 10) throw new ErrorValidacion("La contraseña debe tener al menos 10 caracteres.");
  if (clave.length > 72) throw new ErrorValidacion("La contraseña no puede pasar de 72 caracteres.");
  if (clave !== repetir) throw new ErrorValidacion("Las dos contraseñas no coinciden.");

  const { error } = await supabase.auth.updateUser({ password: clave });
  if (error) {
    if (error.code === "same_password") throw new ErrorValidacion("La nueva contraseña debe ser distinta de la actual.");
    if (error.code === "weak_password") throw new ErrorValidacion("Esa contraseña es demasiado fácil de adivinar. Elige otra.");
    throw new ErrorValidacion("No se pudo cambiar la contraseña. Inténtalo de nuevo.");
  }
}
