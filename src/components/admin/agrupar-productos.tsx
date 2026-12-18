"use client";

import { useState } from "react";
import { crearGrupoMenu } from "@/app/admin/actions";
import { CampoNegocio } from "@/components/admin/campo-negocio";
import { estiloCampo } from "@/components/admin/estilos";
import { Boton, FormAccion } from "@/components/admin/ui";
import { formatUsd } from "@/lib/precios";
import type { Categoria, Producto } from "@/types/menu";

const sinCategoria = "sin-categoria";

export function AgruparProductos({ negocioId, categorias, candidatos }: {
  negocioId: string;
  categorias: Categoria[];
  candidatos: Producto[];
}) {
  const [categoria, setCategoria] = useState("");
  const [nombre, setNombre] = useState("");
  const [seleccion, setSeleccion] = useState<Record<string, string>>({});
  const opciones = [...categorias.map(({ id, nombre }) => ({ id, nombre })), { id: sinCategoria, nombre: "Sin categoría" }]
    .filter(({ id }) => candidatos.filter((p) => (p.categoria_id ?? sinCategoria) === id).length >= 2);
  const productos = candidatos.filter((p) => (p.categoria_id ?? sinCategoria) === categoria);
  const elegidos = productos.filter((p) => Object.hasOwn(seleccion, p.id));
  const foto = elegidos.find((p) => p.foto_url)?.foto_url;
  const disponibles = elegidos.filter((p) => p.disponible);
  const listo = Boolean(nombre.trim()) && elegidos.length >= 2 && elegidos.every((p) => seleccion[p.id].trim());

  function limpiar() {
    setCategoria("");
    setNombre("");
    setSeleccion({});
  }

  return (
    <details>
      <summary className="cursor-pointer text-lg font-semibold text-brand-text">Agrupar productos existentes</summary>
      <p className="mt-2 text-sm text-ink-muted">Muestra dos o más productos como opciones de un mismo plato. Cada uno conserva su precio y stock.</p>
      {opciones.length === 0 ? (
        <p className="mt-3 text-sm text-ink-muted">Necesitas al menos dos productos de la misma categoría que aún estén sin agrupar.</p>
      ) : (
        <FormAccion accion={async (previo, datos) => {
          if (!listo) return { error: "Completa el nombre del plato y el de cada variante." };
          const estado = await crearGrupoMenu(previo, datos);
          if (estado.ok) limpiar();
          return estado;
        }} conservar className="mt-4 space-y-4">
          <CampoNegocio id={negocioId} />
          <label className="block space-y-1 text-sm font-semibold">
            <span>1. Elige una categoría</span>
            <select className={estiloCampo} value={categoria} onChange={(e) => {
              limpiar();
              setCategoria(e.target.value);
            }}>
              <option value="">Selecciona una categoría</option>
              {opciones.map(({ id, nombre }) => <option key={id} value={id}>{nombre}</option>)}
            </select>
          </label>
          {categoria && (
            <fieldset className="space-y-2">
              <legend className="mb-1 text-sm font-semibold">2. Marca los productos que quieres unir</legend>
              <p className="text-sm text-ink-muted">{elegidos.length} seleccionados · mínimo 2, máximo 20</p>
              <div className="max-h-64 space-y-1 overflow-y-auto rounded-xl border border-line p-2">
                {productos.map((p) => {
                  const elegido = Object.hasOwn(seleccion, p.id);
                  return (
                    <label key={p.id} className="flex cursor-pointer items-start gap-3 rounded-lg px-2 py-2 text-sm hover:bg-surface-100">
                      <input type="checkbox" name="producto" value={p.id} checked={elegido} disabled={!elegido && elegidos.length >= 20} className="mt-1 accent-brand" onChange={(e) => {
                        const siguiente = { ...seleccion };
                        if (e.target.checked) siguiente[p.id] = "";
                        else delete siguiente[p.id];
                        setSeleccion(siguiente);
                      }} />
                      <span className="flex flex-1 justify-between gap-2"><span>{p.nombre}</span><span className="shrink-0 text-ink-muted">{formatUsd(p.precio_usd)}</span></span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
          )}
          {elegidos.length >= 2 && (
            <div className="grid gap-4 xl:grid-cols-2">
              <fieldset className="space-y-3">
                <legend className="mb-1 text-sm font-semibold">3. Nombra el plato y sus opciones</legend>
                <label className="block space-y-1 text-sm">
                  <span>Nombre del plato</span>
                  <input name="nombre" required maxLength={120} placeholder="Ej. Taco de jamón y queso" value={nombre} onChange={(e) => setNombre(e.target.value)} className={estiloCampo} />
                </label>
                {elegidos.map((p, i) => (
                  <label key={p.id} className="block space-y-1 text-sm">
                    <span>{p.nombre}</span>
                    <input name={`etiqueta-${p.id}`} aria-label={`Nombre de variante de ${p.nombre}`} value={seleccion[p.id]} required maxLength={60} placeholder={i === 0 ? "Ej. Medio" : "Ej. Completo"} onChange={(e) => {
                      setSeleccion({ ...seleccion, [p.id]: e.target.value });
                    }} className={estiloCampo} />
                  </label>
                ))}
              </fieldset>
              <section aria-label="Vista previa en el menú" className="space-y-2 self-start rounded-xl border border-line bg-surface-100 p-4">
                <h3 className="text-xs font-semibold text-ink-muted">Vista previa en el menú</h3>
                {foto && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={foto} alt="" className="h-16 w-16 rounded-lg object-cover" />
                )}
                <p className="font-semibold">{nombre.trim() || "Nombre del plato"}</p>
                <p className="text-sm text-brand-text">{disponibles.length ? `Desde ${formatUsd(Math.min(...disponibles.map((p) => p.precio_usd)))}` : "Agotado"}</p>
                <ul className="space-y-1 border-t border-line pt-2 text-sm">
                  {elegidos.map((p, i) => <li key={p.id} className="flex justify-between gap-2"><span>{seleccion[p.id].trim() || `Opción ${i + 1}`}</span><span>{formatUsd(p.precio_usd)}</span></li>)}
                </ul>
              </section>
            </div>
          )}
          {categoria && (
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" onClick={limpiar} className="rounded-lg border border-line px-3 py-2 text-sm font-semibold">Descartar borrador</button>
              {listo && <Boton>Guardar grupo</Boton>}
            </div>
          )}
        </FormAccion>
      )}
    </details>
  );
}
