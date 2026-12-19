import Link from "next/link";
import { EstadoVacio } from "@/components/brand/estado-vacio";
import { AvisoPausa, tarjeta, Titulo, type Contexto } from "@/components/admin/panel-base";
import { GraficoVentas } from "@/components/admin/grafico-ventas";
import type { Panel } from "@/lib/admin";
import { DIAS_TOP, type DatosDashboard, type Totales } from "@/lib/panel-datos";
import { EstadoPedidoBadge } from "@/components/admin/estado-pedido";
import { formatBs, formatUsd } from "@/lib/precios";
import { Icono } from "@/components/iconos";
import type { VistaVentas } from "@/lib/fechas";

const VISTAS: { vista: VistaVentas; texto: string }[] = [
  { vista: "dias", texto: "Días" },
  { vista: "semanas", texto: "Semanas" },
  { vista: "meses", texto: "Meses" },
];


function Kpi({ titulo, t, id }: { titulo: string; t: Totales; id: string }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-3" data-kpi={id}>
      <div>
        <p className="text-sm font-semibold">{titulo}</p>
        <p className="mt-1 text-xs text-ink-muted">{formatBs(t.total_bs)} · {t.pedidos} {t.pedidos === 1 ? "pedido" : "pedidos"}</p>
      </div>
      <p className="font-display text-lg font-semibold tabular-nums">{formatUsd(t.total_usd)}</p>
    </div>
  );
}

const chip = (activo: boolean) =>
  `rounded-brand-sm px-3 py-1 text-xs font-semibold ${activo ? "bg-brand text-accent" : "border border-line text-ink-muted hover:bg-surface-100"}`;

export function VistaDashboard({ panel, datos, contexto }: { panel: Panel; datos: DatosDashboard; contexto: Contexto }) {
  const { kpis, serie, grano, masVendidos, vista, topDias, pedidosNuevos, hoy, recientes } = datos;
  const enlace = (v: VistaVentas, t: number) => `${contexto.base}?vista=${v}&top=${t}`;
  const maxUnidades = Math.max(...masVendidos.map((p) => p.unidades), 1);

  return (
    <main>
      <AvisoPausa panel={panel} contexto={contexto} />
      <Titulo>Resumen</Titulo>

      <section aria-labelledby="pedidos-por-atender" className="panel-entrada mb-6 flex flex-wrap items-center justify-between gap-5 rounded-2xl border border-line bg-linear-to-br from-surface-200 to-brand/12 p-5 sm:p-7">
        <div className="flex items-center gap-4">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand text-accent" aria-hidden="true"><Icono nombre="cubiertos" /></span>
          <div>
          <h2 id="pedidos-por-atender" className="font-display text-xl font-semibold sm:text-2xl">
            {pedidosNuevos > 0 ? `${pedidosNuevos} ${pedidosNuevos === 1 ? "pedido por atender" : "pedidos por atender"}` : "Sin pedidos pendientes"}
          </h2>
          {pedidosNuevos > 0 && <p className="mt-1 text-sm text-ink-muted">Revisa los pedidos nuevos antes de confirmarlos.</p>}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href={`${contexto.base}/pedidos${pedidosNuevos > 0 ? "?estado=nuevo" : ""}`} className="panel-accion inline-flex min-h-11 items-center rounded-xl bg-brand px-4 text-sm font-semibold text-accent hover:bg-deep">
            {pedidosNuevos > 0 ? "Revisar pedidos" : "Ver pedidos"}
          </Link>
          <Link href={`${contexto.base}/menu`} className="panel-accion inline-flex min-h-11 items-center rounded-xl border border-line px-4 text-sm font-semibold hover:bg-surface-100">
            Editar menú
          </Link>
        </div>
      </section>

      <div className="panel-entrada grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(290px,0.44fr)]">
        <section aria-labelledby="recientes" className={tarjeta}>
          <div className="flex items-center justify-between gap-2">
            <h2 id="recientes" className="font-display text-lg font-semibold">Pedidos recientes</h2>
            <Link href={`${contexto.base}/pedidos`} className="text-xs font-semibold text-brand-text">Ver todos →</Link>
          </div>
          {recientes.length === 0 ? (
            <EstadoVacio texto="Todavía no hay pedidos." />
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full border-collapse text-[13px]">
                <thead>
                  <tr className="text-left text-[11.5px] uppercase tracking-[0.04em] text-ink-muted">
                    <th className="pb-2.5 font-semibold">Cliente</th>
                    <th className="hidden pb-2.5 font-semibold sm:table-cell">Productos</th>
                    <th className="pb-2.5 font-semibold">Total</th>
                    <th className="pb-2.5 font-semibold">Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {recientes.map((p) => (
                    <tr key={p.id} className="border-t border-line">
                      <td className="py-2.5 pr-3 font-medium">{p.cliente}</td>
                      <td className="hidden max-w-[240px] truncate py-2.5 pr-3 text-ink-muted sm:table-cell">{p.resumen || "—"}</td>
                      <td className="py-2.5 pr-3 tabular-nums">{formatUsd(p.total_usd)}</td>
                      <td className="py-2.5"><EstadoPedidoBadge estado={p.estado} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section aria-labelledby="resumen-ventas" className={tarjeta}>
          <h2 id="resumen-ventas" className="font-display text-lg font-semibold">Resumen de ventas</h2>
          <div className="mt-1 divide-y divide-line">
            <Kpi id="hoy" titulo="Ventas hoy" t={kpis.hoy} />
            <Kpi id="siete" titulo="Últimos 7 días" t={kpis.sieteDias} />
            <Kpi id="treinta" titulo="Últimos 30 días" t={kpis.treintaDias} />
          </div>
        </section>
      </div>

      <div className="mt-5">
        <section aria-labelledby="top" className={tarjeta}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="top" className="text-[14.5px] font-semibold">Más vendidos</h2>
            <nav aria-label="Periodo de más vendidos" className="flex gap-1.5">
              {DIAS_TOP.map((d) => (
                <Link key={d} href={enlace(vista, d)} aria-current={d === topDias ? "true" : undefined} className={chip(d === topDias)}>
                  {d} días
                </Link>
              ))}
            </nav>
          </div>
          {masVendidos.length === 0 ? (
            <EstadoVacio texto="Todavía no hay ventas en este periodo." />
          ) : (
            <ol className="mt-4 space-y-3.5">
              {masVendidos.map((p, i) => (
                <li key={`${p.producto_id ?? p.nombre}-${i}`} data-vendido={p.nombre}>
                  <div className="mb-1.5 flex items-baseline justify-between gap-3 text-[13px]">
                    <span className="min-w-0 truncate">{i + 1}. {p.nombre}</span>
                    <span className="shrink-0 text-ink-muted">{p.unidades} u. · {formatUsd(p.total_usd)}</span>
                  </div>
                  <progress value={p.unidades} max={maxUnidades} aria-label={`${p.unidades} unidades de ${p.nombre}`} className="block h-1.5 w-full appearance-none overflow-hidden rounded-full bg-line [&::-moz-progress-bar]:bg-brand [&::-webkit-progress-bar]:bg-line [&::-webkit-progress-value]:bg-brand" />
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>

      <section aria-labelledby="ventas" className={`${tarjeta} mt-6`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 id="ventas" className="text-[14.5px] font-semibold">Ventas</h2>
            <p className="mt-1 text-xs text-ink-muted">Pedidos confirmados, pagados, listos y entregados. Fechas en hora de Venezuela.</p>
          </div>
          <nav aria-label="Periodo del gráfico" className="flex gap-1.5">
            {VISTAS.map((v) => (
              <Link key={v.vista} href={enlace(v.vista, topDias)} aria-current={v.vista === vista ? "true" : undefined} className={chip(v.vista === vista)}>
                {v.texto}
              </Link>
            ))}
          </nav>
        </div>
        <div className="mt-4">
          <GraficoVentas serie={serie} grano={grano} anioActual={hoy.slice(0, 4)} />
        </div>
      </section>
    </main>
  );
}
