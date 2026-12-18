"use client";

import { useState } from "react";
import { crearGrupoMenu } from "@/app/admin/actions";
import { CampoNegocio } from "@/components/admin/campo-negocio";
import { estiloCampo } from "@/components/admin/estilos";
import { Boton, FormAccion } from "@/components/admin/ui";
import { formatUsd } from "@/lib/precios";
import type { Producto } from "@/types/menu";

export function AgruparProductos({ negocioId, candidatos }: { negocioId: string; candidatos: Producto[] }) {
  const [nombre, setNombre] = useState("");
  const [seleccion, setSeleccion] = useState<Record<string, string>>({});
  const [vista, setVista] = useState(false);
  const elegidos = candidatos.filter((p) => Object.hasOwn(seleccion, p.id));
  const disponibles = elegidos.filter((p) => p.disponible);
  const listo = nombre.trim() && elegidos.length >= 2 && elegidos.every((p) => seleccion[p.id].trim());
  const foto = elegidos.find((p) => p.foto_url)?.foto_url;

  return (
    <details className="mt-4">
      <summary className="cursor-pointer text-sm font-semibold text-brand-text">Agrupar productos existentes</summary>
      <FormAccion accion={async (previo, datos) => {
        if (!vista || !listo) return { error: "Revisa la vista previa antes de guardar el grupo." };
        return crearGrupoMenu(previo, datos);
      }} conservar className="mt-3 space-y-3">
        <CampoNegocio id={negocioId} />
        <label className="block space-y-1 text-sm">
          <span>Nombre común del plato</span>
          <input name="nombre" required maxLength={120} value={nombre} onChange={(e) => { setNombre(e.target.value); setVista(false); }} className={estiloCampo} />
        </label>
        <p className="text-sm text-ink-muted">Elige productos de una misma categoría y asigna un nombre a cada variante.</p>
        {!candidatos.length && <p className="text-sm text-ink-muted">No hay productos disponibles para agrupar.</p>}
        <div className="max-h-80 space-y-2 overflow-y-auto">
          {candidatos.map((p) => {
            const elegido = Object.hasOwn(seleccion, p.id);
            const bloqueado = !elegido && (elegidos.length >= 20 || (elegidos.length > 0 && p.categoria_id !== elegidos[0].categoria_id));
            return (
              <div key={p.id} className={`rounded-lg bg-surface-100 p-2 ${bloqueado ? "opacity-50" : ""}`}>
                <label className="flex items-start gap-2 text-sm">
                  <input type="checkbox" name="producto" value={p.id} checked={elegido} disabled={bloqueado} className="mt-1 accent-brand" onChange={(e) => {
                    const siguiente = { ...seleccion };
                    if (e.target.checked) siguiente[p.id] = "";
                    else delete siguiente[p.id];
                    setSeleccion(siguiente);
                    setVista(false);
                  }} />
                  <span>{p.nombre} <span className="text-xs text-ink-muted">{formatUsd(p.precio_usd)}</span></span>
                </label>
                {elegido && <input name={`etiqueta-${p.id}`} value={seleccion[p.id]} required maxLength={60} aria-label={`Nombre de variante de ${p.nombre}`} onChange={(e) => {
                  setSeleccion({ ...seleccion, [p.id]: e.target.value });
                  setVista(false);
                }} className={`${estiloCampo} mt-2`} />}
              </div>
            );
          })}
        </div>
        <button type="button" disabled={!listo} className="rounded-lg border border-line px-3 py-2 text-sm font-semibold disabled:opacity-50" onClick={() => setVista(true)}>Ver vista previa</button>
        {vista && listo && (
          <div className="space-y-2 rounded-xl border border-line bg-surface-100 p-3">
            <p className="text-xs font-semibold text-ink-muted">Vista previa en el menú</p>
            {foto && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={foto} alt="" className="h-16 w-16 rounded-lg object-cover" />
            )}
            <p className="font-semibold">{nombre}</p>
            <p className="text-sm text-brand-text">{disponibles.length ? `Desde ${formatUsd(Math.min(...disponibles.map((p) => p.precio_usd)))}` : "Agotado"}</p>
            <ul className="space-y-1 text-sm">
              {elegidos.map((p) => <li key={p.id} className="flex justify-between gap-2"><span>{seleccion[p.id]}</span><span>{formatUsd(p.precio_usd)}</span></li>)}
            </ul>
            <Boton>Guardar grupo</Boton>
          </div>
        )}
      </FormAccion>
    </details>
  );
}
