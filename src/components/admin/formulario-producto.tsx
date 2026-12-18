"use client";

import { useRef, useState } from "react";
import { actualizarProducto, crearProducto, guardarVariantes } from "@/app/admin/actions";
import { CampoNegocio } from "@/components/admin/campo-negocio";
import { estiloCampo } from "@/components/admin/estilos";
import { reducirImagen } from "@/components/admin/subir-imagen";
import { Boton, FormAccion } from "@/components/admin/ui";
import type { Estado } from "@/lib/validacion";
import type { Categoria, GrupoMenu, Producto } from "@/types/menu";

export type OpcionEditable = { id: string; etiqueta: string; precio: number };
type Fila = { clave: number; id?: string; etiqueta?: string; precio?: number };

function filasIniciales(producto?: Producto, opciones?: OpcionEditable[]): Fila[] {
  const filas: Fila[] = opciones?.map((o, i) => ({ ...o, clave: i })) ??
    (producto ? [{ clave: 0, id: producto.id, precio: producto.precio_usd }] : []);
  while (filas.length < 2) filas.push({ clave: filas.length });
  return filas;
}

export function FormularioProducto({
  negocioId, categorias, producto, grupo, opciones,
}: {
  negocioId: string;
  categorias: Categoria[];
  producto?: Producto;
  grupo?: GrupoMenu;
  opciones?: OpcionEditable[];
}) {
  const [variantes, setVariantes] = useState(!!grupo);
  const [filas, setFilas] = useState(() => filasIniciales(producto, opciones));
  const [version, setVersion] = useState(0);
  const siguiente = useRef(filas.length);
  const categoria = producto?.categoria_id ?? "";

  async function guardar(previo: Estado, datos: FormData) {
    if (!variantes) return producto ? actualizarProducto(previo, datos) : crearProducto(previo, datos);

    const archivo = datos.get("archivo");
    if (archivo instanceof File && archivo.size > 0) {
      try {
        const foto = await reducirImagen(archivo, 480);
        datos.set("archivo", new File([foto], "plato", { type: foto.type }));
      } catch {
        return { error: "No se pudo leer la foto. Prueba con otra imagen." };
      }
    }

    const resultado = await guardarVariantes(previo, datos);
    if (resultado.ok && !producto && !grupo) {
      setVariantes(false);
      setFilas(filasIniciales());
      siguiente.current = 2;
      setVersion((actual) => actual + 1);
    }
    return resultado;
  }

  return (
    <FormAccion accion={guardar} conservar={variantes || !!producto} className="mt-3">
      <div key={version} className="space-y-3">
        <CampoNegocio id={negocioId} />
        {grupo ? <input type="hidden" name="grupo" value={grupo.id} /> :
          producto && <input type="hidden" name="id" value={producto.id} />}
        <label className="block space-y-1 text-sm">
          <span>{variantes ? "Nombre del plato" : "Nombre"}</span>
          <input name="nombre" required maxLength={120} defaultValue={grupo?.nombre ?? producto?.nombre} className={estiloCampo} />
        </label>
        <label className="block space-y-1 text-sm">
          <span>Descripción (opcional)</span>
          <input name="descripcion" maxLength={500} defaultValue={grupo ? grupo.descripcion ?? "" : producto?.descripcion ?? ""} className={estiloCampo} />
        </label>
        <label className="block space-y-1 text-sm">
          <span>Categoría</span>
          <select name="categoria" defaultValue={categoria} className={estiloCampo}>
            <option value="">Sin categoría</option>
            {categorias.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-2 rounded-xl bg-surface-100 px-3 py-2.5 text-sm font-semibold">
          <input type="checkbox" checked={variantes} disabled={!!grupo} onChange={(e) => setVariantes(e.target.checked)} className="accent-brand" />
          Este producto tiene variantes
        </label>
        {!variantes && !producto && (
          <label className="block space-y-1 text-sm">
            <span>Precio en dólares</span>
            <input name="precio" required inputMode="decimal" placeholder="1,50" className={estiloCampo} />
          </label>
        )}
        {variantes && (
          <>
            <div className="space-y-2">
              {(grupo?.foto_url ?? producto?.foto_url) && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={grupo?.foto_url ?? producto?.foto_url ?? ""} alt="Foto del plato" className="h-20 w-20 rounded-xl object-cover" />
              )}
              <label className="block space-y-1 text-sm">
                <span>Foto del plato (opcional)</span>
                <input name="archivo" type="file" accept="image/*" className="block w-full text-sm file:mr-2 file:rounded-lg file:border file:border-line file:bg-surface-100 file:px-3 file:py-2" />
              </label>
            </div>
            <fieldset className="space-y-2">
              <legend className="mb-1 text-sm font-semibold">Opciones y precios</legend>
              {producto && !grupo && <p className="text-xs text-ink-muted">La primera opción conserva el stock y el historial del producto actual.</p>}
              {filas.map((fila, i) => (
                <div key={fila.clave} className="grid grid-cols-[minmax(0,1fr)_minmax(5.5rem,8rem)_auto] items-end gap-2 rounded-xl bg-surface-100 p-2">
                  <input type="hidden" name="fila" value={fila.clave} />
                  <input type="hidden" name={`variante-id-${fila.clave}`} value={fila.id ?? ""} />
                  <label className="min-w-0 space-y-1 text-xs">
                    <span>Opción {i + 1}</span>
                    <input name={`variante-nombre-${fila.clave}`} required maxLength={60} defaultValue={fila.etiqueta} className={estiloCampo} />
                  </label>
                  <label className="min-w-0 space-y-1 text-xs">
                    <span>Precio USD {i + 1}</span>
                    <input name={`variante-precio-${fila.clave}`} required inputMode="decimal" defaultValue={fila.precio?.toFixed(2).replace(".", ",")} className={estiloCampo} />
                  </label>
                  {!fila.id && filas.length > 2 && (
                    <button type="button" aria-label={`Quitar opción ${i + 1}`} onClick={() => setFilas(filas.filter((f) => f.clave !== fila.clave))} className="min-h-11 w-8 rounded-lg text-danger">×</button>
                  )}
                </div>
              ))}
              {filas.length < 20 && (
                <button type="button" className="rounded-lg border border-line px-3 py-2 text-sm font-semibold text-brand-text" onClick={() => {
                  const clave = siguiente.current++;
                  setFilas((actuales) => [...actuales, { clave }]);
                }}>Añadir variante</button>
              )}
            </fieldset>
          </>
        )}
        <Boton>{grupo || producto ? "Guardar cambios" : "Agregar producto"}</Boton>
      </div>
    </FormAccion>
  );
}
