import { VistaClientes } from "@/components/admin/vista-clientes";
import { VistaDashboard } from "@/components/admin/vista-dashboard";
import { VistaPedidos } from "@/components/admin/vista-pedidos";
import { VistaConfiguracion, VistaMenu } from "@/components/admin/vistas";
import type { Contexto } from "@/components/admin/panel-base";
import type { Panel } from "@/lib/admin";
import { hoyCaracas } from "@/lib/fechas";
import { crearClienteServidor } from "@/lib/supabase/server";
import type { GrupoMenu } from "@/types/menu";
import { cargarAsistente, cargarClientes, cargarDashboard, cargarPedidos, leerFiltrosDashboard, leerFiltrosPedidos } from "@/lib/panel-datos";

// Las cinco pantallas con sus datos. Las rutas del dueño (/admin/*) y las del super admin
// (/superadmin/locales/[slug]/*) son envoltorios de una línea sobre estas.
export type Params = Record<string, string | string[] | undefined>;
type Props = { panel: Panel; contexto: Contexto };

export async function PaginaDashboard({ panel, contexto, params }: Props & { params: Params }) {
  const { vista, topDias } = leerFiltrosDashboard(params);
  const datos = await cargarDashboard(panel.negocio.id, vista, topDias);
  return <VistaDashboard panel={panel} datos={datos} contexto={contexto} />;
}

export async function PaginaMenu({ panel, contexto }: Props) {
  const supabase = await crearClienteServidor();
  const grupos = await supabase.from("menu_grupos").select("id,nombre,descripcion,foto_url,opciones:menu_grupo_opciones(producto_id,etiqueta)").eq("negocio_id", panel.negocio.id);
  if (grupos.error) throw new Error(`No se pudieron leer las variantes: ${grupos.error.message}`);
  return <VistaMenu panel={panel} contexto={contexto} grupos={(grupos.data ?? []) as GrupoMenu[]} />;
}

export async function PaginaPedidos({ panel, contexto, params }: Props & { params: Params }) {
  const filtros = leerFiltrosPedidos(params);
  const supabase = await crearClienteServidor();
  const [{ pedidos, total }, { data: ultimo, error: errorUltimo }] = await Promise.all([
    cargarPedidos(panel.negocio.id, filtros),
    supabase.from("pedidos").select("id, created_at").eq("negocio_id", panel.negocio.id)
      .order("created_at", { ascending: false }).order("id", { ascending: false }).limit(1)
      .maybeSingle<{ id: string; created_at: string }>(),
  ]);
  return <VistaPedidos ultimoPedido={errorUltimo ? undefined : ultimo} ahora={Date.now()} panel={panel} pedidos={pedidos} total={total} filtros={filtros} contexto={contexto} />;
}

export async function PaginaClientes({ panel, contexto, params }: Props & { params: Params }) {
  const clientes = await cargarClientes(panel.negocio.id);
  const r = params.recurrentes;
  const soloRecurrentes = (Array.isArray(r) ? r[0] : r) === "1";
  return <VistaClientes panel={panel} clientes={clientes} soloRecurrentes={soloRecurrentes} anioActual={hoyCaracas().slice(0, 4)} contexto={contexto} />;
}

export async function PaginaConfiguracion({ panel, contexto }: Props) {
  const asistente = await cargarAsistente(panel.negocio.id);
  return <VistaConfiguracion panel={panel} asistente={asistente} contexto={contexto} />;
}
