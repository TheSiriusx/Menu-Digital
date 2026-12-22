import Link from "next/link";
import { EstadoVacio } from "@/components/brand/estado-vacio";
import { cambiarEstadoPedido } from "@/app/admin/actions";
import { ActualizarPedidos, type MarcaPedido } from "@/components/admin/actualizar-pedidos";
import { CampoNegocio } from "@/components/admin/campo-negocio";
import { EstadoPedidoBadge } from "@/components/admin/estado-pedido";
import { botonPrimario, estiloCampo } from "@/components/admin/estilos";
import { AvisoPausa, Editable, tarjeta, Titulo, type Contexto } from "@/components/admin/panel-base";
import { Boton, FormAccion } from "@/components/admin/ui";
import { WhatsAppVinculo } from "@/components/admin/whatsapp-vinculo";
import type { Panel } from "@/lib/admin";
import { fechaHora } from "@/lib/fechas";
import { POR_PAGINA, type FiltrosPedidos } from "@/lib/panel-datos";
import { ESTADOS, ETIQUETA_ESTADO, TRANSICIONES } from "@/lib/pedidos-estados";
import { formatBs, formatUsd, usdToBs } from "@/lib/precios";
import type { Pedido } from "@/types/panel";

function enlacePagina(base: string, f: FiltrosPedidos, pagina: number) {
  const q = new URLSearchParams();
  if (f.buscar) q.set("buscar", f.buscar);
  if (f.estado) q.set("estado", f.estado);
  if (f.desde) q.set("desde", f.desde);
  if (f.hasta) q.set("hasta", f.hasta);
  if (pagina > 1) q.set("pagina", String(pagina));
  const texto = q.toString();
  return `${base}/pedidos${texto ? `?${texto}` : ""}`;
}

const MINUTOS_PARA_RESALTAR = 10;

function textoEspera(minutos: number) {
  if (minutos === 0) return "Menos de 1 min de espera";
  if (minutos < 60) return `${minutos} min de espera`;
  const horas = Math.floor(minutos / 60);
  const resto = minutos % 60;
  return `${horas} h${resto ? ` ${resto} min` : ""} de espera`;
}

function totalPedido(pedido: Pedido) {
  return pedido.total_usd + (pedido.delivery_usd ?? 0);
}

function Detalle({ pedido, negocioId }: { pedido: Pedido; negocioId: string }) {
  const acciones = TRANSICIONES[pedido.estado];
  const domicilio = pedido.entrega === "domicilio";
  const total = totalPedido(pedido);
  return (
    <div className="mt-3 space-y-3 border-t border-line pt-3 text-sm">
      <ul className="space-y-1">
        {pedido.items.map((i) => (
          <li key={i.id} className="flex justify-between gap-3">
            <span className="min-w-0 wrap-anywhere">{i.cantidad} × {i.nombre_producto}</span>
            <span className="shrink-0 tabular-nums text-ink-muted">{formatUsd(i.cantidad * i.precio_unitario_usd)}</span>
          </li>
        ))}
      </ul>
      {domicilio && (
        <dl className="space-y-1 text-ink-muted">
          <div className="flex flex-wrap justify-between gap-x-3">
            <dt>Subtotal</dt>
            <dd className="tabular-nums">{formatUsd(pedido.total_usd)}</dd>
          </div>
          <div className="flex flex-wrap justify-between gap-x-3">
            <dt>Delivery</dt>
            <dd className="tabular-nums">{pedido.delivery_usd === null ? "Por confirmar" : formatUsd(pedido.delivery_usd)}</dd>
          </div>
        </dl>
      )}
      <p className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <span className="text-item">{domicilio && pedido.delivery_usd === null ? "Total sin delivery" : "Total"}</span>
        <span className="text-right tabular-nums">
          <span className="text-total">{formatUsd(total)}</span>
          {pedido.tasa_bs > 0 && <span className="block text-caption text-ink-muted">{formatBs(usdToBs(total, pedido.tasa_bs))}</span>}
        </span>
      </p>
      <dl className="grid grid-cols-1 gap-x-4 gap-y-1 sm:grid-cols-[auto_minmax(0,1fr)]">
        <dt className="text-ink-muted">Teléfono</dt>
        <dd>
          <a href={`https://wa.me/${pedido.cliente_telefono}`} target="_blank" rel="noopener noreferrer" className="underline">
            {pedido.cliente_telefono}
          </a>
        </dd>
        <dt className="text-ink-muted">Entrega</dt>
        <dd>{pedido.entrega === "domicilio" ? `A domicilio${pedido.direccion ? `: ${pedido.direccion}` : ""}` : "Retira en el local"}</dd>
        {pedido.metodo_pago && (
          <>
            <dt className="text-ink-muted">Pago</dt>
            <dd>{pedido.metodo_pago}</dd>
          </>
        )}
        {pedido.notas && (
          <>
            <dt className="text-ink-muted">Notas</dt>
            <dd className="break-words">{pedido.notas}</dd>
          </>
        )}
        <dt className="text-ink-muted">Tasa</dt>
        <dd className="tabular-nums">{pedido.tasa_bs > 0 ? `Bs ${String(pedido.tasa_bs).replace(".", ",")} por $1 al momento del pedido` : "—"}</dd>
      </dl>

      {acciones.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {acciones.map((a) =>
            a.peligro ? (
              <details key={a.estado}>
                <summary className="cursor-pointer rounded-[10px] border border-line bg-surface-200 px-3 py-1.5 text-[13px] font-semibold text-danger">{a.texto}</summary>
                <FormAccion accion={cambiarEstadoPedido} className="mt-2">
                  <CampoNegocio id={negocioId} />
                  <input type="hidden" name="id" value={pedido.id} />
                  <input type="hidden" name="estado" value={a.estado} />
                  <p className="mb-2">Se devuelve el stock de los productos. ¿Seguro?</p>
                  <Boton variante="peligro" tamano="compacto">Sí, cancelar</Boton>
                </FormAccion>
              </details>
            ) : (
              <FormAccion key={a.estado} accion={cambiarEstadoPedido}>
                <CampoNegocio id={negocioId} />
                <input type="hidden" name="id" value={pedido.id} />
                <input type="hidden" name="estado" value={a.estado} />
                <Boton variante="suave" tamano="compacto">{a.texto}</Boton>
              </FormAccion>
            ),
          )}
        </div>
      )}
    </div>
  );
}

export function VistaPedidos({
  panel,
  pedidos,
  ultimoPedido,
  ahora,
  total,
  filtros,
  contexto,
}: {
  panel: Panel;
  pedidos: Pedido[];
  ultimoPedido: MarcaPedido | null | undefined;
  ahora: number;
  total: number;
  filtros: FiltrosPedidos;
  contexto: Contexto;
}) {
  const paginas = Math.max(1, Math.ceil(total / POR_PAGINA));
  const hayFiltros = Boolean(filtros.buscar || filtros.estado || filtros.desde || filtros.hasta);

  return (
    <main>
      <AvisoPausa panel={panel} contexto={contexto} />
      <Titulo descripcion="Abre un pedido para ver el detalle y cambiar su estado.">Pedidos</Titulo>
      <ActualizarPedidos key={panel.negocio.id} negocioId={panel.negocio.id} ultimo={ultimoPedido} />
      <WhatsAppVinculo key={panel.negocio.id} negocioId={panel.negocio.id} soloAviso />

      <form method="get" action={`${contexto.base}/pedidos`} className={`${tarjeta} mb-5 flex flex-wrap items-end gap-3`} aria-label="Filtrar pedidos">
        <label className="flex min-w-0 basis-full flex-col gap-1 text-sm sm:max-w-sm">
          Buscar por nombre o teléfono
          <input type="search" name="buscar" maxLength={80} defaultValue={filtros.buscar} className={estiloCampo} />
        </label>
        <label className="flex min-w-0 max-w-full flex-col gap-1 text-sm">
          Estado
          <select name="estado" defaultValue={filtros.estado ?? ""} className={`${estiloCampo} w-40! max-w-full max-[280px]:px-2`}>
            <option value="">Todos</option>
            {ESTADOS.map((e) => <option key={e} value={e}>{ETIQUETA_ESTADO[e]}</option>)}
          </select>
        </label>
        <label className="flex min-w-0 max-w-full flex-col gap-1 text-sm">
          Desde
          <input type="date" name="desde" defaultValue={filtros.desde ?? ""} className={`${estiloCampo} w-40! max-w-full max-[280px]:px-2`} />
        </label>
        <label className="flex min-w-0 max-w-full flex-col gap-1 text-sm">
          Hasta
          <input type="date" name="hasta" defaultValue={filtros.hasta ?? ""} className={`${estiloCampo} w-40! max-w-full max-[280px]:px-2`} />
        </label>
        <button type="submit" className={botonPrimario}>Filtrar</button>
        {hayFiltros && <Link href={`${contexto.base}/pedidos`} className="py-2.5 text-sm text-ink-muted underline">Quitar filtros</Link>}
      </form>

      <p className="mb-3 text-sm text-ink-muted" role="status">
        {total === 0 ? "No hay pedidos" : `${total} ${total === 1 ? "pedido" : "pedidos"}`}
        {hayFiltros ? " con estos filtros" : ""}.
      </p>

      {total === 0 && !hayFiltros && <EstadoVacio texto="Cuando un cliente te pida por WhatsApp, su pedido aparece aquí." />}

      {pedidos.length === 0 && total > 0 && (
        <p className="mb-3 text-sm">
          Esa página no existe. <Link href={enlacePagina(contexto.base, filtros, 1)} className="underline">Ir a la primera</Link>
        </p>
      )}

      <Editable panel={panel} contexto={contexto}>
        <ul className="space-y-2" aria-label="Lista de pedidos">
          {pedidos.map((p) => {
            const espera = p.estado === "nuevo" ? Math.max(0, Math.floor((ahora - Date.parse(p.created_at)) / 60_000)) : null;
            const pendiente = espera !== null && espera >= MINUTOS_PARA_RESALTAR;
            return (
              <li key={p.id} data-pedido={p.id} data-estado={p.estado} data-espera-prolongada={pendiente || undefined} className={`${tarjeta}${pendiente ? " border-danger/40 bg-danger/5" : ""}`}>
                <details>
                  <summary className="flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="min-w-0 flex-1">
                      <span className="block text-item wrap-anywhere">{p.cliente_nombre || p.cliente_telefono}</span>
                      <span className="block text-caption text-ink-muted">{fechaHora(p.created_at)}</span>
                      {espera !== null && (
                        <span data-espera-pedido className={`mt-1 block text-caption ${pendiente ? "font-semibold text-danger" : "text-ink-muted"}`}>
                          {pendiente && "Sin atender · "}{textoEspera(espera)}
                        </span>
                      )}
                    </span>
                    <span className="text-price">{formatUsd(totalPedido(p))}</span>
                    <EstadoPedidoBadge estado={p.estado} />
                  </summary>
                  <Detalle pedido={p} negocioId={panel.negocio.id} />
                </details>
              </li>
            );
          })}
        </ul>
      </Editable>

      {paginas > 1 && (
        <nav aria-label="Páginas" className="mt-5 flex items-center justify-between text-sm">
          {filtros.pagina > 1 ? (
            <Link href={enlacePagina(contexto.base, filtros, filtros.pagina - 1)} rel="prev" className="rounded-[10px] border border-line bg-surface-200 px-4 py-2 font-semibold hover:bg-surface-100">← Anterior</Link>
          ) : <span />}
          <span className="text-ink-muted">Página {filtros.pagina} de {paginas}</span>
          {filtros.pagina < paginas ? (
            <Link href={enlacePagina(contexto.base, filtros, filtros.pagina + 1)} rel="next" className="rounded-[10px] border border-line bg-surface-200 px-4 py-2 font-semibold hover:bg-surface-100">Siguiente →</Link>
          ) : <span />}
        </nav>
      )}
    </main>
  );
}
