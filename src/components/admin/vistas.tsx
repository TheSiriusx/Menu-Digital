import {
  actualizarAjustes,
  actualizarColor,
  alternarCategoria,
  actualizarTasa,
  borrarCategoria,
  cambiarClave,
  crearCategoria,
  crearProducto,
  crearGrupoMenu,
  eliminarGrupoMenu,
  moverCategoria,
  quitarLogo,
  quitarPortada,
  renombrarCategoria,
  subirLogo,
  subirPortada,
} from "@/app/admin/actions";
import type { ReactNode } from "react";
import { Icono, type NombreIcono } from "@/components/iconos";
import { EstadoVacio } from "@/components/brand/estado-vacio";
import { CampoNegocio } from "@/components/admin/campo-negocio";
import { CampoColor } from "@/components/admin/campo-color";
import { ProductoFila } from "@/components/admin/producto-fila";
import { SubirImagen } from "@/components/admin/subir-imagen";
import { WhatsAppVinculo } from "@/components/admin/whatsapp-vinculo";
import { Boton, FormAccion } from "@/components/admin/ui";
import { estiloCampo } from "@/components/admin/estilos";
import { AvisoPausa, Editable, tarjeta, Titulo, type Contexto } from "@/components/admin/panel-base";
import { VistaQR } from "@/components/admin/vista-qr";
import { Interruptor } from "@/components/admin/interruptor";
import { VistaAsistente } from "@/components/admin/vista-asistente";
import type { ConfigAsistente } from "@/lib/asistente";
import type { Panel } from "@/lib/admin";
import { ACENTO_POR_DEFECTO } from "@/lib/color";
import type { ProductoPanel } from "@/types/panel";
import type { GrupoMenu } from "@/types/menu";

// ---------------------------------------------------------------- editar menú

function FlechaCategoria({
  id,
  negocioId,
  direccion,
  deshabilitada,
}: {
  id: string;
  negocioId: string;
  direccion: "arriba" | "abajo";
  deshabilitada: boolean;
}) {
  return (
    <form action={moverCategoria}>
      <CampoNegocio id={negocioId} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="direccion" value={direccion} />
      <button
        type="submit"
        disabled={deshabilitada}
        aria-label={direccion === "arriba" ? "Subir" : "Bajar"}
        className="h-8 w-8 rounded-full border border-line text-sm disabled:opacity-30"
      >
        {direccion === "arriba" ? "↑" : "↓"}
      </button>
    </form>
  );
}

export function VistaMenu({ panel, contexto, grupos }: { panel: Panel; contexto: Contexto; grupos: GrupoMenu[] }) {
  const { negocio, categorias, productos } = panel;

  const gruposCategorias: { clave: string; titulo: string; oculta: boolean; productos: ProductoPanel[] }[] = [
    ...categorias.map((c) => ({
      clave: c.id,
      titulo: c.nombre,
      oculta: !c.activa,
      productos: productos.filter((p) => p.categoria_id === c.id),
    })),
    {
      clave: "sin-categoria",
      titulo: "Sin categoría",
      oculta: false,
      productos: productos.filter((p) => !categorias.some((c) => c.id === p.categoria_id)),
    },
  ].filter((g) => g.productos.length > 0);

  return (
    <main>
      <AvisoPausa panel={panel} contexto={contexto} />
      <Titulo descripcion="Precio, foto, disponibilidad y stock de cada producto. Toca la foto para cambiarla. Deja el stock vacío si no llevas control: entonces siempre está disponible.">
        Editar menú
      </Titulo>
      <Editable panel={panel} contexto={contexto}>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
          <div className="space-y-6">
            <section aria-labelledby="nuevo" className={tarjeta}>
              <details>
                <summary id="nuevo" className="cursor-pointer text-lg font-semibold">Agregar producto</summary>
                <FormAccion accion={crearProducto} className="mt-3 space-y-2">
                  <CampoNegocio id={negocio.id} />
                  <label className="block text-sm">
                    Nombre
                    <input name="nombre" required maxLength={120} className={estiloCampo} />
                  </label>
                  <label className="block text-sm">
                    Descripción (opcional)
                    <input name="descripcion" maxLength={500} className={estiloCampo} />
                  </label>
                  <label className="block text-sm">
                    Precio en dólares
                    <input name="precio" required inputMode="decimal" placeholder="1,50" className={estiloCampo} />
                  </label>
                  <label className="block text-sm">
                    Categoría
                    <select name="categoria" defaultValue="" className={estiloCampo}>
                      <option value="">Sin categoría</option>
                      {categorias.map((c) => (
                        <option key={c.id} value={c.id}>{c.nombre}</option>
                      ))}
                    </select>
                  </label>
                  <Boton>Agregar</Boton>
                </FormAccion>
              </details>
            </section>

            <section aria-labelledby="lista" className="space-y-4">
              <h2 id="lista" className="text-lg font-semibold">Productos</h2>
              {gruposCategorias.length === 0 && <EstadoVacio forma="sonrisa" texto="Todavía no hay productos." />}
              {gruposCategorias.map((g) => (
                <details key={g.clave} open className="group overflow-hidden rounded-2xl border border-line bg-surface-200">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 [&::-webkit-details-marker]:hidden">
                    <h3 className="text-[14.5px] font-semibold">
                      {g.titulo} <span className="font-medium text-ink-muted">({g.productos.length} {g.productos.length === 1 ? "producto" : "productos"})</span>
                      {g.oculta && <span className="ml-2 rounded-full bg-surface-100 px-2 py-0.5 text-xs font-medium text-ink-muted">Oculta en el menú</span>}
                    </h3>
                    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-ink-muted transition-transform group-open:rotate-180"><path d="M6 9l6 6 6-6" /></svg>
                  </summary>
                  <ul className="divide-y divide-line border-t border-line">
                    {g.productos.map((p, i) => (
                      <ProductoFila
                        key={p.id}
                        producto={p}
                        negocioId={negocio.id}
                        categorias={categorias}
                        tasaBs={negocio.tasa_bs}
                        primero={i === 0}
                        ultimo={i === g.productos.length - 1}
                      />
                    ))}
                  </ul>
                </details>
              ))}
            </section>
          </div>

          <aside className="space-y-6" aria-label="Categorías">
            <section className={tarjeta}>
              <h2 className="text-lg font-semibold">Tamaños y variantes</h2>
              <p className="mt-1 text-sm text-ink-muted">Agrupa productos de la misma categoría. Cada opción conserva su precio y producto.</p>
              {grupos.map((g) => <div key={g.id} className="mt-3 rounded-xl bg-surface-100 p-3"><p className="font-semibold">{g.nombre}</p><p className="text-xs text-ink-muted">{g.opciones.map((o) => o.etiqueta).join(" · ")}</p><FormAccion accion={eliminarGrupoMenu} className="mt-2"><CampoNegocio id={negocio.id} /><input type="hidden" name="grupo" value={g.id} /><Boton variante="suave" tamano="compacto">Separar productos</Boton></FormAccion></div>)}
              <details className="mt-4"><summary className="cursor-pointer text-sm font-semibold text-brand-text">Crear grupo de variantes</summary>
                <FormAccion accion={crearGrupoMenu} conservar className="mt-3 space-y-3">
                  <CampoNegocio id={negocio.id} />
                  <label className="block text-sm">Nombre del plato<input name="nombre" required maxLength={120} className={`${estiloCampo} mt-1`} /></label>
                  <p className="text-xs text-ink-muted">Selecciona al menos dos productos de la misma categoría y escribe el tamaño de cada uno.</p>
                  <div className="max-h-80 space-y-2 overflow-y-auto">{productos.filter((p) => !grupos.some((g) => g.opciones.some((o) => o.producto_id === p.id))).map((p) => <div key={p.id} className="rounded-lg bg-surface-100 p-2"><label className="flex items-center gap-2 text-sm"><input type="checkbox" name="producto" value={p.id} />{p.nombre}</label><input name={`etiqueta-${p.id}`} maxLength={60} aria-label={`Tamaño de ${p.nombre}`} placeholder="Ej. Medio" className={`${estiloCampo} mt-1`} /></div>)}</div>
                  <Boton>Crear grupo</Boton>
                </FormAccion>
              </details>
            </section>
            <section aria-labelledby="nueva" className={tarjeta}>
              <h2 id="nueva" className="text-lg font-semibold">Nueva categoría</h2>
              <FormAccion accion={crearCategoria} className="mt-2 flex flex-wrap items-center gap-2">
                <CampoNegocio id={negocio.id} />
                <input name="nombre" required maxLength={60} aria-label="Nombre de la categoría" placeholder="Ej. Bebidas" className={`${estiloCampo} w-44!`} />
                <Boton>Agregar</Boton>
              </FormAccion>
            </section>

            <section aria-labelledby="categorias" className={tarjeta}>
              <h2 id="categorias" className="text-lg font-semibold">Categorías</h2>
              <p className="text-sm text-ink-muted">Una categoría oculta desaparece del menú con todos sus productos.</p>
              {categorias.length === 0 && <p className="mt-2 text-ink-muted">Todavía no hay categorías.</p>}
              <ul className="divide-y divide-line">
                {categorias.map((c, i) => {
                  const cantidad = productos.filter((p) => p.categoria_id === c.id).length;
                  return (
                    <li key={c.id} className="py-3" data-categoria={c.nombre}>
                      <div className="flex items-center justify-between gap-2">
                        <p className="min-w-0 truncate font-medium">
                          {c.nombre} <span className="text-sm font-normal text-ink-muted">({cantidad})</span>
                        </p>
                        <div className="flex shrink-0 gap-1">
                          <FlechaCategoria id={c.id} negocioId={negocio.id} direccion="arriba" deshabilitada={i === 0} />
                          <FlechaCategoria id={c.id} negocioId={negocio.id} direccion="abajo" deshabilitada={i === categorias.length - 1} />
                        </div>
                      </div>
                      <form action={alternarCategoria} className="mt-1.5">
                        <CampoNegocio id={negocio.id} />
                        <input type="hidden" name="id" value={c.id} />
                        <input type="hidden" name="activa" value={String(!c.activa)} />
                        <Interruptor encendido={c.activa} si="Visible" no="Oculta" etiqueta={`${c.nombre}: ${c.activa ? "visible en el menú" : "oculta del menú"}`} />
                      </form>
                      <details className="mt-1">
                        <summary className="cursor-pointer text-sm text-ink-muted">Renombrar o borrar</summary>
                        <FormAccion accion={renombrarCategoria} className="mt-2 flex flex-wrap items-center gap-2">
                          <CampoNegocio id={negocio.id} />
                          <input type="hidden" name="id" value={c.id} />
                          <input name="nombre" required maxLength={60} aria-label="Nuevo nombre" defaultValue={c.nombre} className={`${estiloCampo} w-44!`} />
                          <Boton>Guardar</Boton>
                        </FormAccion>
                        <details className="mt-3">
                          <summary className="cursor-pointer text-sm text-danger">Borrar categoría</summary>
                          <form action={borrarCategoria} className="mt-2">
                            <CampoNegocio id={negocio.id} />
                            <input type="hidden" name="id" value={c.id} />
                            <p className="mb-2 text-sm">
                              Los {cantidad} productos de esta categoría no se borran: quedan «Sin categoría».
                            </p>
                            <Boton variante="peligro">Sí, borrar categoría</Boton>
                          </form>
                        </details>
                      </details>
                    </li>
                  );
                })}
              </ul>
            </section>
          </aside>
        </div>
      </Editable>
    </main>
  );
}

// ---------------------------------------------------------------- configuración

export function FormularioClave() {
  return (
    <section aria-labelledby="clave" className={tarjeta}>
      <h2 id="clave" className="text-lg font-semibold">Cambiar contraseña</h2>
      <FormAccion accion={cambiarClave} className="mt-3 space-y-3">
        <label className="block text-sm">
          Nueva contraseña (mínimo 10 caracteres)
          <input name="clave" type="password" required minLength={10} maxLength={72} autoComplete="new-password" className={estiloCampo} />
        </label>
        <label className="block text-sm">
          Repite la contraseña
          <input name="repetir" type="password" required minLength={10} maxLength={72} autoComplete="new-password" className={estiloCampo} />
        </label>
        <Boton>Cambiar contraseña</Boton>
      </FormAccion>
    </section>
  );
}

function SeccionConfiguracion({ titulo, descripcion, icono, children }: { titulo: string; descripcion?: string; icono: NombreIcono; children: ReactNode }) {
  return (
    <details className="group rounded-2xl border border-line bg-surface-200 print:border-0">
      <summary className="flex min-h-18 cursor-pointer list-none items-center gap-4 px-4 py-4 sm:px-5 print:hidden [&::-webkit-details-marker]:hidden">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-surface-100 text-brand-text"><Icono nombre={icono} tamano={22} /></span>
        <span className="min-w-0 flex-1"><span className="block text-base font-semibold">{titulo}</span>{descripcion && <span className="block text-sm text-ink-muted">{descripcion}</span>}</span>
        <Icono nombre="chevron" tamano={19} className="rotate-90 text-ink-muted transition-transform group-open:-rotate-90" />
      </summary>
      <div className="px-4 pb-5 sm:px-5 print:p-0">{children}</div>
    </details>
  );
}

export function VistaConfiguracion({ panel, asistente, contexto }: { panel: Panel; asistente: ConfigAsistente | null; contexto: Contexto }) {
  const { negocio } = panel;

  return (
    <main>
      <AvisoPausa panel={panel} contexto={contexto} />
      <Titulo descripcion="Administra los datos de tu local.">Configuración</Titulo>
      <Editable panel={panel} contexto={contexto}>
        <div className="grid gap-4 lg:grid-cols-2 lg:items-start print:hidden">
          <section aria-labelledby="tasa" className={tarjeta}>
            <h2 id="tasa" className="text-lg font-semibold">Tasa del día</h2>
            <p className="mt-1 text-sm text-ink-muted">Bolívares por cada dólar.</p>
            <FormAccion accion={actualizarTasa} conservar className="mt-4 flex flex-wrap items-end gap-3">
              <CampoNegocio id={negocio.id} />
              <label className="block text-sm font-semibold">Bs por $1
                <input name="tasa" inputMode="decimal" required defaultValue={negocio.tasa_bs > 0 ? String(negocio.tasa_bs).replace(".", ",") : ""} className={`${estiloCampo} mt-1 w-36!`} />
              </label>
              <Boton>Guardar tasa</Boton>
            </FormAccion>
          </section>
          <section aria-labelledby="local" className={tarjeta}>
            <div className="flex items-center justify-between gap-3">
              <div><h2 id="local" className="text-lg font-semibold">Datos del local</h2><p className="mt-1 text-sm text-ink-muted">Información básica de tu negocio.</p></div>
              {negocio.logo_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={negocio.logo_url} alt="Logo del local" className="h-14 w-14 shrink-0 rounded-full object-cover" />
              ) : <span aria-hidden="true" className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-surface-100 text-xl font-semibold text-ink-muted">{negocio.nombre.charAt(0).toUpperCase()}</span>}
            </div>
            <FormAccion accion={actualizarAjustes} conservar className="mt-4 space-y-3">
              <CampoNegocio id={negocio.id} />
              <label className="block text-sm">Nombre del local<input name="nombre" required maxLength={80} defaultValue={negocio.nombre} className={`${estiloCampo} mt-1`} /></label>
              <label className="block text-sm">WhatsApp para recibir pedidos<input name="telefono" inputMode="tel" defaultValue={negocio.telefono_whatsapp ?? ""} placeholder="584121234567" className={`${estiloCampo} mt-1`} /><span className="mt-1 block text-xs text-ink-muted">Con código de país. Ej: 584121234567 o 0412-1234567.</span></label>
              <label className="block text-sm">Descripción<input name="descripcion" maxLength={200} defaultValue={negocio.descripcion ?? ""} placeholder="Cuéntales a tus clientes sobre tu local" className={`${estiloCampo} mt-1`} /></label>
              <Boton>Guardar ajustes</Boton>
            </FormAccion>
          </section>
        </div>
      </Editable>

      <div className="mt-5 space-y-3">
        <SeccionConfiguracion titulo="Logo, portada y color" descripcion="Personaliza la apariencia de tu menú." icono="ajustes">
          <Editable panel={panel} contexto={contexto}>
            <div className="space-y-5">
              <div className="flex flex-wrap items-center gap-4">
                {negocio.logo_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={negocio.logo_url} alt="Logo del local" className="h-20 w-20 rounded-full object-cover" />
                ) : <div aria-hidden="true" className="flex h-20 w-20 items-center justify-center rounded-full bg-surface-100 text-2xl font-semibold text-ink-muted">{negocio.nombre.charAt(0).toUpperCase()}</div>}
                <div className="flex flex-wrap items-start gap-2">
                  <SubirImagen accion={subirLogo} campos={{ negocio: negocio.id }} lado={256} texto={negocio.logo_url ? "Cambiar logo" : "Subir logo"} />
                  {negocio.logo_url && <form action={quitarLogo}><CampoNegocio id={negocio.id} /><Boton variante="suave">Quitar logo</Boton></form>}
                </div>
              </div>
              <section aria-labelledby="titulo-portada" className="space-y-3 border-t border-line pt-4">
                <div>
                  <h3 id="titulo-portada" className="font-semibold">Foto de portada</h3>
                  <p className="text-sm text-ink-muted">Se muestra arriba en el menú público. Usa una foto horizontal con lo más importante en el centro.</p>
                </div>
                {negocio.portada_url && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={negocio.portada_url} alt="Portada actual" className="aspect-[2.8/1] w-full max-w-lg rounded-xl object-cover" />
                )}
                <div className="flex flex-wrap items-start gap-2">
                  <SubirImagen accion={subirPortada} campos={{ negocio: negocio.id }} lado={1440} proporcion={2.8} texto={negocio.portada_url ? "Cambiar portada" : "Subir portada"} />
                  {negocio.portada_url && (
                    <FormAccion accion={quitarPortada}>
                      <CampoNegocio id={negocio.id} />
                      <Boton variante="suave" tamano="compacto">Quitar portada</Boton>
                    </FormAccion>
                  )}
                </div>
              </section>
              <FormAccion accion={actualizarColor} conservar className="space-y-3 border-t border-line pt-4">
                <CampoNegocio id={negocio.id} />
                <div className="text-sm font-semibold">Color del menú<CampoColor inicial={negocio.color} defecto={ACENTO_POR_DEFECTO} /></div>
                <Boton>Guardar color</Boton>
              </FormAccion>
            </div>
          </Editable>
        </SeccionConfiguracion>
        <SeccionConfiguracion titulo="WhatsApp de pedidos" descripcion="Conecta o vuelve a vincular tu cuenta." icono="chat">
          <WhatsAppVinculo negocioId={negocio.id} />
        </SeccionConfiguracion>
        <SeccionConfiguracion titulo="Código QR" descripcion="Comparte o imprime el enlace de tu menú." icono="cuadricula">
          <VistaQR nombre={negocio.nombre} slug={negocio.slug} />
        </SeccionConfiguracion>
        <SeccionConfiguracion titulo="Asistente de WhatsApp" descripcion="Horarios, pagos y mensajes." icono="chat">
          <VistaAsistente panel={panel} config={asistente} contexto={contexto} />
        </SeccionConfiguracion>
        {!contexto.superadmin && <SeccionConfiguracion titulo="Contraseña" descripcion="Administra el acceso a tu cuenta." icono="escudo"><FormularioClave /></SeccionConfiguracion>}
      </div>
    </main>
  );
}
