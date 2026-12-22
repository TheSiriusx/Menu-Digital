"use server";

import { createClient } from "@supabase/supabase-js";
import { MAX_POR_PRODUCTO, normalizarTelefono, type DatosPedido } from "@/lib/pedido";

type Linea = { producto: string; cantidad: number };

// Cliente propio y sin caché: el de src/lib/supabase.ts guarda respuestas 60 s (sirve para leer el menú,
// no para esto: cada llamada debe llegar a la base).
function clientePublico() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }) },
  });
}

// Guarda el carrito del menú y devuelve el código corto que va al final del mensaje de WhatsApp
// (ver supabase/migrations/0013_pedido_web.sql). Va sin sesión, con la clave pública: la función de la base
// valida productos, cantidades y topes. Si algo falla devuelve null y el menú manda el bloque largo de siempre.
export async function guardarPedidoWeb(slug: string, lineas: Linea[], entrega: "retiro" | "domicilio"): Promise<string | null> {
  if (typeof slug !== "string" || !/^[a-z0-9-]{3,60}$/.test(slug)) return null;
  if (entrega !== "retiro" && entrega !== "domicilio") return null;
  if (!Array.isArray(lineas) || lineas.length < 1 || lineas.length > 50) return null;
  const items = lineas.map((l) => ({ producto: String(l?.producto ?? ""), cantidad: Math.trunc(Number(l?.cantidad)) }));
  if (items.some((i) => !/^[0-9a-f-]{36}$/.test(i.producto) || !(i.cantidad >= 1 && i.cantidad <= MAX_POR_PRODUCTO))) return null;

  try {
    const { data, error } = await clientePublico().rpc("guardar_pedido_web", { p_negocio: slug, p_items: items, p_entrega: entrega });
    return !error && typeof data === "string" && /^[2-9A-HJKMNP-Z]{6}$/.test(data) ? data : null;
  } catch {
    return null;
  }
}

// Suma una visita al menú (métricas del super admin, migración 0014). La llama el navegador una vez por día y
// local; la función de la base ignora locales pausados o inexistentes y tiene tope diario. Nunca falla hacia afuera.
export async function registrarVisita(slug: string): Promise<void> {
  if (typeof slug !== "string" || !/^[a-z0-9-]{3,60}$/.test(slug)) return;
  try {
    await clientePublico().rpc("contar_visita", { p_negocio: slug });
  } catch {
    // Una visita sin contar no le importa al cliente.
  }
}

export async function confirmarPedidoMenu(
  slug: string,
  intento: string,
  lineas: Linea[],
  datos: DatosPedido,
  telefono: string,
  subtotal: number,
  tasa: number,
  envio: number | null,
): Promise<{ pedido: string } | { error: string }> {
  const numero = normalizarTelefono(telefono);
  if (!numero) return { error: "Escribe un número de WhatsApp válido, con código de país o en formato local." };
  try {
    const { data, error } = await clientePublico().rpc("confirmar_pedido_menu", {
      p_slug: slug, p_intento: intento, p_items: lineas, p_telefono: numero,
      p_nombre: datos.nombre, p_entrega: datos.entrega, p_direccion: datos.direccion,
      p_notas: datos.notas, p_subtotal: subtotal, p_tasa: tasa, p_envio: envio,
    });
    if (!error && data?.ok && typeof data.pedido_id === "string") return { pedido: data.pedido_id };
    const mensajes: Record<string, string> = {
      negocio_pausado: "Este local no está recibiendo pedidos por ahora.",
      fuera_horario: "El local está cerrado y no recibe pedidos fuera de su horario.",
      solo_retiro: "El local solo ofrece retiro. Cambia la forma de entrega e inténtalo de nuevo.",
      stock_insuficiente: "Ya no hay suficiente stock para tu pedido. Ajusta las cantidades.",
      producto_no_disponible: "Un producto de tu carrito ya no está disponible.",
      montos_actualizados: "Cambió un precio, la tasa o la tarifa. Recarga el menú y revisa el total antes de confirmar.",
      demasiados_pedidos: "Se recibieron muchos pedidos. Espera un momento e inténtalo de nuevo.",
    };
    return { error: mensajes[data?.error] ?? "No pudimos confirmar el pedido. Verifica los datos e inténtalo de nuevo." };
  } catch {
    return { error: "No pudimos confirmar el pedido. Inténtalo de nuevo." };
  }
}
