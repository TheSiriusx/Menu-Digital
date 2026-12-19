"use client";

import { useEffect, useRef, useState, type FormEvent, type MouseEvent, type ReactNode, type TouchEvent } from "react";
import { flushSync } from "react-dom";
import { guardarPedidoWeb } from "@/app/[slug]/actions";
import { Cantidad, Miniatura, ProductoCard } from "@/components/producto-card";
import { LineaDeslizable } from "@/components/linea-deslizable";
import { TabsCategorias } from "@/components/tabs-categorias";
import {
  cantidadTotal,
  construirMensaje,
  lineasDelCarrito,
  MAX_POR_PRODUCTO,
  normalizarTelefono,
  totalUsd,
  urlWhatsApp,
  type DatosPedido,
} from "@/lib/pedido";
import { formatBs, formatUsd, usdToBs } from "@/lib/precios";
import { useCarrito } from "@/lib/use-carrito";
import type { CategoriaConProductos, GrupoMenu, Menu, Producto } from "@/types/menu";

type Props = {
  negocio: { slug: string; nombre: string; telefono_whatsapp: string | null; tasa_bs: number };
  categorias: CategoriaConProductos[];
  grupos: GrupoMenu[];
  sinCategoria: Producto[];
  soloRetiro?: boolean;
  delivery: Menu["delivery"];
  pie?: ReactNode; // va al final de la lista, por encima de la barra del pedido
};

const esMovil = () => !window.matchMedia("(min-width: 64rem)").matches;
const reducirMovimiento = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function transformarFicha(tarjeta: DOMRect, dialogo: DOMRect) {
  const desplazamiento = `translate(${tarjeta.left - dialogo.left}px, ${tarjeta.top - dialogo.top}px)`;
  return `${desplazamiento} scale(${tarjeta.width / dialogo.width}, ${tarjeta.height / dialogo.height})`;
}

const campo =
  "mt-1.5 w-full rounded-[10px] border border-borde bg-background px-3.5 py-2.5 text-base font-normal outline-offset-0 focus-visible:border-(--acento) focus-visible:outline-2";

export function MenuPedido({ negocio, categorias, grupos, sinCategoria, soloRetiro = false, delivery, pie }: Props) {
  const { carrito, cambiar: cambiarCarrito } = useCarrito(negocio.slug);
  const [pedidoAbierto, setPedidoAbierto] = useState(false);
  const [quitado, setQuitado] = useState<{ id: string; nombre: string; cantidad: number } | null>(null);
  const dialogo = useRef<HTMLDialogElement>(null);
  const ficha = useRef<HTMLDialogElement>(null);
  const animacionFicha = useRef<Animation | null>(null);
  const tarjetaFicha = useRef<HTMLLIElement | null>(null);
  const [platoFicha, setPlatoFicha] = useState<{ producto: Producto; grupo?: GrupoMenu } | null>(null);
  const grupoActivo = platoFicha?.grupo;
  const [opcion, setOpcion] = useState("");
  const [cantidadOpcion, setCantidadOpcion] = useState(1);
  const [busqueda, setBusqueda] = useState("");
  const [categoriaMovil, setCategoriaMovil] = useState("");
  const inicioGesto = useRef<{ x: number; y: number; movido: boolean } | null>(null);
  const bloquearToqueHasta = useRef(0);
  const listadoMenu = useRef<HTMLElement>(null);
  const [datos, setDatos] = useState<DatosPedido>({
    nombre: "",
    entrega: "retiro",
    direccion: "",
    notas: "",
  });
  const [enviando, setEnviando] = useState(false);

  const categoriasConProductos = categorias.filter((c) => c.productos.length > 0);
  const pestañas = [
    ...categoriasConProductos.map(({ id, nombre }) => ({ id, nombre })),
    ...(sinCategoria.length ? [{ id: "otros", nombre: "Otros" }] : []),
  ];
  const activaMovil = pestañas.some(({ id }) => id === categoriaMovil) ? categoriaMovil : pestañas[0]?.id;
  const todos = [...categoriasConProductos.flatMap((c) => c.productos), ...sinCategoria];
  const porId = new Map(todos.map((p) => [p.id, p]));
  // Solo agrupar relaciones explícitas completas dentro de una misma categoría visible.
  const gruposValidos = grupos.filter((g) => g.opciones.length >= 2 && g.opciones.every((o) => porId.has(o.producto_id)) && new Set(g.opciones.map((o) => porId.get(o.producto_id)?.categoria_id)).size === 1);
  const grupoPorProducto = new Map(gruposValidos.flatMap((g) => g.opciones.map((o) => [o.producto_id, g] as const)));
  const etiquetaPorProducto = new Map(gruposValidos.flatMap((g) => g.opciones.map((o) => [o.producto_id, o.etiqueta] as const)));
  const nombres = Object.fromEntries(gruposValidos.flatMap((g) => g.opciones.map((o) => [o.producto_id, `${g.nombre} · ${o.etiqueta}`])));
  const opcionesDelGrupo = (g: GrupoMenu) => [...g.opciones].sort((a, b) =>
    (porId.get(a.producto_id)?.orden ?? 0) - (porId.get(b.producto_id)?.orden ?? 0)
    || a.etiqueta.localeCompare(b.etiqueta, "es"));
  const fotoGrupo = (g: GrupoMenu) => g.foto_url ?? opcionesDelGrupo(g)
    .map((o) => porId.get(o.producto_id)).find((p) => p?.foto_url)?.foto_url ?? null;
  const normalizar = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const termino = normalizar(busqueda.trim());
  const coincide = (p: Producto) => {
    const grupo = grupoPorProducto.get(p.id);
    const texto = grupo
      ? [grupo.nombre, grupo.descripcion, ...grupo.opciones.flatMap((o) => {
        const miembro = porId.get(o.producto_id);
        return [o.etiqueta, miembro?.nombre, miembro?.descripcion];
      })]
      : [p.nombre, p.descripcion];
    return !termino || normalizar(texto.join(" ")).includes(termino);
  };
  const categoriasVisibles = categoriasConProductos.map((c) => ({ ...c, productos: c.productos.filter(coincide) })).filter((c) => c.productos.length > 0);
  const otrosVisibles = sinCategoria.filter(coincide);
  const lineas = lineasDelCarrito(carrito, todos);
  const total = totalUsd(lineas);
  const envio = datos.entrega === "domicilio" && delivery.modo === "tarifa" ? delivery.tarifa : null;
  const totalConEnvio = total + (envio ?? 0);
  const tasa = negocio.tasa_bs;
  const puedePedir = normalizarTelefono(negocio.telefono_whatsapp) !== null;
  const varianteElegida = porId.get(opcion);
  const cantidadDisponible = MAX_POR_PRODUCTO - (carrito[opcion] ?? 0);
  const totalVariante = varianteElegida ? (Math.round(varianteElegida.precio_usd * 100) * cantidadOpcion) / 100 : null;
  const fotoFicha = platoFicha?.producto.foto_url;

  useEffect(() => {
    if (termino || pestañas.length < 2) return;
    let cuadro = 0;

    function actualizarCategoria() {
      cuadro = 0;
      if (!esMovil()) return;
      const listado = listadoMenu.current;
      const barra = listado?.previousElementSibling;
      if (!listado || !barra) return;
      const limite = barra.getBoundingClientRect().bottom + 8;
      const secciones = Array.from(listado.querySelectorAll<HTMLElement>(":scope > section[id^='cat-']"));
      const actual = secciones.findLast((seccion) => seccion.getBoundingClientRect().top <= limite) ?? secciones[0];
      if (actual) setCategoriaMovil(actual.id.slice(4));
    }

    function programar() {
      if (!cuadro) cuadro = requestAnimationFrame(actualizarCategoria);
    }

    programar();
    window.addEventListener("scroll", programar, { passive: true });
    window.addEventListener("resize", programar);
    return () => {
      cancelAnimationFrame(cuadro);
      window.removeEventListener("scroll", programar);
      window.removeEventListener("resize", programar);
    };
  }, [termino, pestañas.length]);

  function seleccionarCategoria(id: string) {
    const seccion = document.getElementById(`cat-${id}`);
    const barra = listadoMenu.current?.previousElementSibling;
    if (!seccion || !barra) return;
    setCategoriaMovil(id);
    window.history.replaceState(window.history.state, "", `#cat-${id}`);
    window.scrollBy({ top: seccion.getBoundingClientRect().top - barra.getBoundingClientRect().height, behavior: "instant" });
  }

  function empezarGesto(evento: TouchEvent<HTMLElement>) {
    if (!esMovil()) return;
    const punto = evento.touches[0];
    if (evento.touches.length !== 1) {
      cancelarGesto(evento);
      return;
    }
    bloquearToqueHasta.current = 0;
    inicioGesto.current = { x: punto.clientX, y: punto.clientY, movido: false };
  }

  function moverGesto(evento: TouchEvent<HTMLElement>) {
    const inicio = inicioGesto.current;
    const punto = evento.touches[0];
    if (inicio && punto && (Math.abs(punto.clientX - inicio.x) > 12 || Math.abs(punto.clientY - inicio.y) > 12)) {
      inicio.movido = true;
    }
  }

  function cancelarGesto(evento: TouchEvent<HTMLElement>) {
    inicioGesto.current = null;
    bloquearToqueHasta.current = evento.timeStamp + 450;
  }

  function terminarGesto(evento: TouchEvent<HTMLElement>) {
    const inicio = inicioGesto.current;
    inicioGesto.current = null;
    if (!inicio || evento.touches.length > 0) return;
    const punto = evento.changedTouches[0];
    if (!punto) return;
    const dx = punto.clientX - inicio.x;
    const dy = punto.clientY - inicio.y;
    if (inicio.movido || Math.abs(dx) > 12 || Math.abs(dy) > 12) {
      bloquearToqueHasta.current = evento.timeStamp + 450;
    }
    if (termino || pestañas.length < 2 || Math.abs(dx) < 55 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
    const indice = pestañas.findIndex(({ id }) => id === activaMovil);
    const siguiente = pestañas[indice + (dx < 0 ? 1 : -1)];
    if (siguiente) seleccionarCategoria(siguiente.id);
  }

  function impedirClicTrasArrastre(evento: MouseEvent<HTMLElement>) {
    // Las activaciones por teclado tienen detail 0 y no proceden de un arrastre.
    if (evento.detail === 0 || evento.timeStamp > bloquearToqueHasta.current) return;
    evento.preventDefault();
    evento.stopPropagation();
  }

  function abrirFicha(producto: Producto, tarjeta: HTMLLIElement, grupo?: GrupoMenu) {
    const dialog = ficha.current;
    if (!dialog || dialog.open) return;

    const origen = tarjeta.getBoundingClientRect();
    tarjetaFicha.current = tarjeta;
    animacionFicha.current?.cancel();
    delete dialog.dataset.cerrando;
    flushSync(() => {
      setPlatoFicha({ producto, grupo });
      setOpcion(grupo ? "" : producto.id);
      setCantidadOpcion(1);
    });

    dialog.showModal();
    if (!origen.width || !origen.height || reducirMovimiento()) return;
    const destino = dialog.getBoundingClientRect();
    if (!destino.width || !destino.height) return;
    animacionFicha.current = dialog.animate(
      [{ transform: transformarFicha(origen, destino), opacity: 0.45 }, { transform: "none", opacity: 1 }],
      { duration: 300, easing: "cubic-bezier(0.2, 0.75, 0.25, 1)" },
    );
  }

  function cerrarFicha() {
    const dialog = ficha.current;
    if (!dialog?.open || dialog.dataset.cerrando) return;
    if (reducirMovimiento()) {
      dialog.close();
      return;
    }

    const estilo = getComputedStyle(dialog);
    const inicio = { transform: estilo.transform, opacity: estilo.opacity };
    const fondo = getComputedStyle(dialog, "::backdrop");
    dialog.style.setProperty("--ficha-fondo-salida", fondo.backgroundColor);
    dialog.style.setProperty("--ficha-desenfoque-salida", fondo.backdropFilter);
    animacionFicha.current?.cancel();
    const tarjeta = tarjetaFicha.current?.getBoundingClientRect();
    const fichaAbierta = dialog.getBoundingClientRect();
    const destino = tarjeta?.width && tarjeta.height && fichaAbierta.width && fichaAbierta.height
      ? transformarFicha(tarjeta, fichaAbierta)
      : "none";
    dialog.dataset.cerrando = "true";
    const salida = dialog.animate([inicio, { transform: destino, opacity: 0 }], {
      duration: 260,
      easing: "ease-in-out",
      fill: "forwards",
    });
    animacionFicha.current = salida;
    salida.onfinish = () => {
      dialog.close();
      salida.cancel();
    };
  }

  useEffect(() => {
    if (!quitado) return;
    const tiempo = window.setTimeout(() => setQuitado(null), 8000);
    return () => window.clearTimeout(tiempo);
  }, [quitado]);

  function cambiar(id: string, delta: number) {
    const cantidad = cambiarCarrito(id, delta);
    const producto = porId.get(id);
    if (cantidad > 0 && producto) {
      setQuitado({ id, cantidad, nombre: nombres[id] ?? producto.nombre });
    }
  }

  function deshacer() {
    if (!quitado) return;
    cambiarCarrito(quitado.id, quitado.cantidad);
    setQuitado(null);
  }

  // Si se quita el último producto con el pedido abierto, se cierra solo.
  useEffect(() => {
    if (lineas.length === 0) dialogo.current?.close();
  }, [lineas.length]);

  // El foco va al propio diálogo (no al primer botón), para que "Cerrar" no aparezca con aro.
  function abrirPedido() {
    dialogo.current?.showModal();
    setPedidoAbierto(true);
    dialogo.current?.focus();
  }

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (enviando || !puedePedir) return;

    // La ventana se abre YA, dentro del clic: si se abriera después de esperar al servidor, el navegador la
    // bloquearía. Luego se le pone la dirección de WhatsApp.
    const ventana = window.open("", "_blank");
    setEnviando(true);
    // El carrito se guarda y el mensaje lleva solo el código corto. Si no se pudo (o tarda), va el bloque largo.
    const codigo = await Promise.race([
      guardarPedidoWeb(negocio.slug, lineas.map((l) => ({ producto: l.producto.id, cantidad: l.cantidad })), datos.entrega).catch(() => null),
      new Promise<null>((listo) => setTimeout(() => listo(null), 6000)),
    ]);
    setEnviando(false);

    const url = urlWhatsApp(negocio.telefono_whatsapp, construirMensaje(negocio, lineas, datos, codigo, delivery, nombres));
    if (!url) {
      ventana?.close();
      return;
    }
    if (ventana) {
      ventana.opener = null;
      ventana.location.href = url;
    } else {
      window.location.href = url; // el navegador bloqueó la ventana nueva
    }

    dialogo.current?.close();
  }

  const lista = (productos: Producto[]) => (
    <ul className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-[repeat(auto-fill,minmax(180px,1fr))]">
      {productos.map((p) => {
        const grupo = grupoPorProducto.get(p.id);
        if (grupo) {
          const miembros = productos.filter((x) => grupo.opciones.some((o) => o.producto_id === x.id));
          if (miembros[0]?.id !== p.id) return null;
          const disponibles = miembros.filter((x) => x.disponible);
          const base = disponibles[0] ?? p;
          const tarjeta = { ...base, nombre: grupo.nombre, descripcion: grupo.descripcion, disponible: disponibles.length > 0, precio_usd: disponibles.length ? Math.min(...disponibles.map((x) => x.precio_usd)) : base.precio_usd, foto_url: fotoGrupo(grupo) };
          return <ProductoCard key={grupo.id} producto={tarjeta} tasaBs={tasa} cantidad={0} desde onAbrirFicha={(origen) => abrirFicha(tarjeta, origen, grupo)} />;
        }
        return (
        <ProductoCard
          key={p.id}
          producto={p}
          tasaBs={tasa}
          cantidad={carrito[p.id] ?? 0}
          onCambiar={(delta) => cambiar(p.id, delta)}
          onAbrirFicha={(tarjeta) => abrirFicha(p, tarjeta)}
        />
        );
      })}
    </ul>
  );
  const articulos = cantidadTotal(lineas);
  const avisoQuitar = quitado && (
    <div className="flex min-h-12 items-center justify-between gap-2 rounded-xl border border-borde bg-card py-1 pr-1.5 pl-3 text-sm text-foreground shadow-md">
      <p role="status" className="min-w-0 break-words">
        Quitaste {quitado.cantidad} × {quitado.nombre}
      </p>
      <button type="button" onClick={deshacer} className="min-h-11 shrink-0 rounded-lg px-2.5 font-semibold text-(--acento-texto) hover:bg-surface">
        Deshacer
      </button>
    </div>
  );

  return (
    <>
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(320px,390px)] lg:items-start lg:gap-7 lg:px-8">
      <div className="min-w-0">
      <div className="px-4 pt-2 sm:px-5 lg:px-0"><label className="sr-only" htmlFor="buscar-platos">Buscar productos</label><input id="buscar-platos" type="search" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Buscar productos" className="w-full rounded-xl border border-borde bg-card px-4 py-2.5 text-base outline-none focus-visible:border-(--acento) focus-visible:ring-2 focus-visible:ring-(--acento)" /></div>
      {!termino && pestañas.length > 1 && (
        <TabsCategorias categorias={pestañas} activaMovil={activaMovil} onSeleccionMovil={seleccionarCategoria} />
      )}
      <main
        ref={listadoMenu}
        onTouchStart={empezarGesto}
        onTouchMove={moverGesto}
        onTouchEnd={terminarGesto}
        onTouchCancel={cancelarGesto}
        onClickCapture={impedirClicTrasArrastre}
        onPointerDownCapture={(e) => { if (e.pointerType === "mouse") bloquearToqueHasta.current = 0; }}
        className={`px-4 sm:px-5 lg:px-0 ${!termino && pestañas.length > 1 ? "max-lg:[touch-action:pan-y_pinch-zoom]" : ""} ${lineas.length > 0 ? "pb-36 lg:pb-16" : "pb-16"}`}
      >
        {todos.length === 0 && <p className="py-16 text-center text-muted">Este menú todavía no tiene productos.</p>}
        {todos.length > 0 && categoriasVisibles.length === 0 && otrosVisibles.length === 0 && <p className="py-12 text-center text-muted">No encontramos productos con esa búsqueda.</p>}

        {categoriasVisibles.map((c) => (
          <section key={c.id} id={`cat-${c.id}`} className="scroll-mt-24 pt-4 lg:scroll-mt-16">
            <h2 className="mb-3 mt-2 font-display text-xl font-semibold sm:text-2xl">{c.nombre}</h2>
            {lista(c.productos)}
          </section>
        ))}

        {otrosVisibles.length > 0 && <section id="cat-otros" className="scroll-mt-24 pt-6 lg:scroll-mt-16"><h2 className="mb-3 font-display text-xl font-semibold sm:text-2xl">Otros</h2>{lista(otrosVisibles)}</section>}
        {pie}
      </main>
      </div>

      <aside aria-label="Tu pedido" className="sticky top-5 hidden rounded-2xl border border-borde bg-card p-5 lg:block">
        <h2 className="font-display text-3xl font-semibold">Tu pedido</h2>
        {lineas.length === 0 ? (
          <p className="mt-5 rounded-xl bg-surface p-4 text-sm text-muted">Elige tus productos para comenzar tu pedido.</p>
        ) : (
          <>
            <fieldset className="mt-5"><legend className="sr-only">¿Cómo recibes tu pedido?</legend><div className={`grid gap-2 ${soloRetiro ? "grid-cols-1" : "grid-cols-2"}`}>
              {([['retiro', 'Retiro'], ['domicilio', 'Delivery']] as const).filter(([v]) => !soloRetiro || v === 'retiro').map(([v, texto]) => <label key={v} className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl border px-3 py-3 text-sm font-semibold ${datos.entrega === v ? 'border-(--acento) bg-(--acento) text-(--sobre-acento)' : 'border-borde'}`}><input className="accent-(--acento)" type="radio" name="entrega-lateral" checked={datos.entrega === v} onChange={() => setDatos({ ...datos, entrega: v })} />{texto}</label>)}
            </div></fieldset>
            <ul className="mt-5 divide-y divide-borde">
              {lineas.map(({ producto, cantidad, subtotalUsd }) => (
                <li key={producto.id} className="flex items-start justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="font-display text-base font-semibold">{grupoPorProducto.get(producto.id)?.nombre ?? producto.nombre}</p>
                    {etiquetaPorProducto.has(producto.id) && <p className="text-sm text-muted">{etiquetaPorProducto.get(producto.id)}</p>}
                    <div className="mt-2"><Cantidad nombre={nombres[producto.id] ?? producto.nombre} cantidad={cantidad} onCambiar={(d) => cambiar(producto.id, d)} compacto /></div>
                  </div>
                  <span className="shrink-0 font-semibold tabular-nums">{formatUsd(subtotalUsd)}</span>
                </li>
              ))}
            </ul>
            {datos.entrega === 'domicilio' && <p className="flex justify-between gap-2 border-t border-borde pt-3 text-sm text-muted"><span>Delivery</span><span>{envio !== null ? formatUsd(envio) : 'Por confirmar'}</span></p>}
            <div className="mt-4 flex items-baseline justify-between gap-3 border-t border-borde pt-4"><span className="font-display text-xl font-semibold">Total</span><span className="text-right"><span className="block font-display text-2xl font-semibold tabular-nums">{formatUsd(totalConEnvio)}</span>{tasa > 0 && <span className="text-xs text-muted">{formatBs(usdToBs(totalConEnvio, tasa))}</span>}</span></div>
            {datos.entrega === 'domicilio' && envio === null && <p className="mt-2 text-xs text-muted">El costo de delivery será confirmado por el local.</p>}
            <button type="button" onClick={abrirPedido} className="mt-5 w-full rounded-xl bg-(--acento) px-4 py-4 font-semibold text-(--sobre-acento)">Continuar con WhatsApp</button>
            <p className="mt-3 text-center text-xs text-muted">El negocio confirma por WhatsApp.</p>
          </>
        )}
      </aside>
      </div>

      {lineas.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-20 mx-auto max-w-xl border-t border-borde bg-card px-5 pt-3.5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-[0_-6px_20px_rgb(36_32_27/0.06)] lg:hidden">
          <button
            type="button"
            onClick={abrirPedido}
            className="flex w-full items-center justify-between rounded-[14px] bg-(--acento) px-4.5 py-3.5 text-(--sobre-acento)"
          >
            <span className="text-sm font-medium">Ver pedido · {articulos}</span>
            <span className="flex items-center gap-2 text-[15px] font-semibold tabular-nums">
              {formatUsd(total)}
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M9 18l6-6-6-6" /></svg>
            </span>
          </button>
        </div>
      )}

      {quitado && !pedidoAbierto && (
        <div className={`fixed inset-x-4 z-30 mx-auto max-w-md lg:right-6 lg:bottom-6 lg:left-auto lg:w-sm ${articulos > 0 ? "bottom-[calc(5.5rem+env(safe-area-inset-bottom))]" : "bottom-[max(1rem,env(safe-area-inset-bottom))]"}`}>
          {avisoQuitar}
        </div>
      )}

      <dialog ref={ficha} onCancel={(e) => { e.preventDefault(); cerrarFicha(); }} aria-labelledby="titulo-variante" className="ficha-variantes origin-top-left mt-auto max-h-[90dvh] w-full max-w-none overscroll-contain rounded-t-3xl bg-card p-0 text-foreground sm:m-auto sm:max-w-md sm:rounded-2xl">
        {fotoFicha && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={fotoFicha} alt="" className="aspect-[16/9] max-h-52 w-full object-cover" />
        )}
        <button type="button" aria-label="Cerrar opciones" onClick={cerrarFicha} className="absolute top-3 right-3 grid size-11 place-items-center rounded-full border border-borde bg-card text-2xl">×</button>
        <form className="space-y-5 px-5 pt-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]" onSubmit={(e) => {
          e.preventDefault();
          if (ficha.current?.dataset.cerrando || !varianteElegida?.disponible || cantidadOpcion > cantidadDisponible) return;
          cambiar(varianteElegida.id, cantidadOpcion);
          cerrarFicha();
        }}>
          <h2 id="titulo-variante" className={`font-display text-2xl font-semibold ${fotoFicha ? "" : "pr-12"}`}>{platoFicha?.producto.nombre}</h2>
          {platoFicha?.producto.descripcion && <p className="text-sm text-muted">{platoFicha.producto.descripcion}</p>}
          {grupoActivo ? <fieldset className="space-y-2">
            <legend className="mb-2 text-base font-semibold">Elige una variante</legend>
            {grupoActivo && opcionesDelGrupo(grupoActivo).map((o) => {
              const p = porId.get(o.producto_id);
              if (!p) return null;
              return (
                <label key={p.id} className={`flex min-h-12 items-center justify-between gap-3 rounded-xl border p-3 ${opcion === p.id ? "border-(--acento) bg-[color-mix(in_srgb,var(--acento)_10%,var(--card))]" : "border-borde"} ${p.disponible ? "cursor-pointer" : "opacity-50"}`}>
                  <span className="flex items-center gap-2 font-medium">
                    <input type="radio" name="variante" value={p.id} checked={opcion === p.id} disabled={!p.disponible} onChange={() => {
                      setOpcion(p.id);
                      setCantidadOpcion((n) => Math.min(n, Math.max(1, MAX_POR_PRODUCTO - (carrito[p.id] ?? 0))));
                    }} className="accent-(--acento)" />
                    {o.etiqueta}{!p.disponible && " · Agotado"}
                  </span>
                  <span className="shrink-0 text-right font-semibold tabular-nums">
                    {formatUsd(p.precio_usd)}
                    {tasa > 0 && <small className="block font-normal text-muted">{formatBs(usdToBs(p.precio_usd, tasa))}</small>}
                  </span>
                </label>
              );
            })}
          </fieldset> : varianteElegida && <p className="font-semibold tabular-nums">
            {formatUsd(varianteElegida.precio_usd)}
            {tasa > 0 && <span className="ml-2 text-sm font-normal text-muted">{formatBs(usdToBs(varianteElegida.precio_usd, tasa))}</span>}
          </p>}
          {(grupoActivo || varianteElegida?.disponible) && <div className="flex items-center justify-between gap-3">
            <span className="font-semibold">Cantidad</span>
            <Cantidad nombre={nombres[opcion] ?? platoFicha?.producto.nombre ?? "producto"} cantidad={cantidadOpcion}
              onCambiar={(d) => setCantidadOpcion((n) => Math.max(1, Math.min(cantidadDisponible, n + d)))} />
          </div>}
          {opcion && cantidadDisponible === 0 && <p className="text-sm text-muted">Ya tienes el máximo de esta variante en tu pedido.</p>}
          <button type="submit" disabled={!varianteElegida?.disponible || cantidadOpcion > cantidadDisponible} className="w-full rounded-xl bg-(--acento) px-4 py-3 font-semibold text-(--sobre-acento) disabled:opacity-50">
            {varianteElegida && !varianteElegida.disponible ? "Agotado" : `Agregar${totalVariante !== null ? ` · ${formatUsd(totalVariante)}` : ""}`}
          </button>
        </form>
      </dialog>

      <dialog
        ref={dialogo}
        onClose={() => setPedidoAbierto(false)}
        tabIndex={-1}
        aria-label="Tu pedido"
        className="m-0 h-dvh max-h-none w-full max-w-none bg-background p-0 text-foreground outline-none backdrop:bg-black/40 sm:mx-auto sm:max-w-xl"
      >
        <form onSubmit={enviar} className="flex h-full flex-col">
          <div className="flex items-center gap-3.5 px-5 pt-6 pb-3">
            <button
              type="button"
              onClick={() => dialogo.current?.close()}
              aria-label="Volver al menú"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-borde bg-card"
            >
              <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
            </button>
            <h2 className="font-display text-xl font-semibold">Tu pedido</h2>
          </div>

          <div className="flex-1 space-y-2.5 overflow-y-auto px-5 pt-2 pb-5">
            <p className="text-xs text-muted lg:hidden">Desliza un producto a la izquierda para quitarlo.</p>
            <ul>
              {lineas.map((l) => (
                <LineaDeslizable
                  key={l.producto.id}
                  nombre={nombres[l.producto.id] ?? l.producto.nombre}
                  quitar={() => cambiar(l.producto.id, -MAX_POR_PRODUCTO)}
                >
                  <Miniatura producto={{ ...l.producto, foto_url: grupoPorProducto.get(l.producto.id)?.foto_url ?? l.producto.foto_url }} tam="h-[52px] w-[52px]" />
                  <div className="min-w-0 flex-1">
                    <p className="text-[14.5px] font-semibold">{grupoPorProducto.get(l.producto.id)?.nombre ?? l.producto.nombre}</p>
                    {etiquetaPorProducto.has(l.producto.id) && <p className="text-sm font-medium text-muted">{etiquetaPorProducto.get(l.producto.id)}</p>}
                    <p className="mt-0.5 text-[12.5px] text-muted tabular-nums">
                      {l.cantidad} × {formatUsd(l.producto.precio_usd)}
                    </p>
                    <div className="mt-1.5">
                      <Cantidad nombre={nombres[l.producto.id] ?? l.producto.nombre} cantidad={l.cantidad} onCambiar={(delta) => cambiar(l.producto.id, delta)} compacto />
                    </div>
                  </div>
                  <span className="shrink-0 text-[14.5px] font-semibold text-(--acento-texto) tabular-nums">{formatUsd(l.subtotalUsd)}</span>
                </LineaDeslizable>
              ))}
            </ul>

            <div className="rounded-[14px] border border-borde bg-card p-4">
              <div className="flex justify-between py-1 text-[13.5px] text-muted">
                <span>Subtotal</span>
                <span className="tabular-nums">{formatUsd(total)}</span>
              </div>
              {tasa > 0 && (
                <div className="flex justify-between py-1 text-[13.5px] text-muted">
                  <span>Tasa del día</span>
                  <span className="tabular-nums">{formatBs(tasa)} / $</span>
                </div>
              )}
              {datos.entrega === "domicilio" && <div className="flex justify-between gap-3 py-1 text-[13.5px] text-muted"><span>Delivery</span><span className="text-right">{envio !== null ? formatUsd(envio) : "Por confirmar según tu dirección"}</span></div>}
              <div className="my-2.5 h-px bg-borde" />
              <div className="flex items-baseline justify-between">
                <span className="text-[15px] font-semibold">Total</span>
                <span className="text-right">
                  <span className="block font-display text-[22px] font-semibold text-(--acento-texto) tabular-nums">{formatUsd(totalConEnvio)}</span>
                  {tasa > 0 && <span className="block text-xs text-muted tabular-nums">{formatBs(usdToBs(totalConEnvio, tasa))}</span>}
                </span>
              </div>
              {datos.entrega === "domicilio" && envio === null && <p className="mt-2 text-xs text-muted">El total no incluye el costo de delivery, que confirmará el local.</p>}
            </div>

            <div className="space-y-4 rounded-[14px] border border-borde bg-card p-4">
              <label className="block text-[13px] font-semibold">
                Tu nombre
                <input
                  required
                  maxLength={60}
                  autoComplete="name"
                  value={datos.nombre}
                  onChange={(e) => setDatos({ ...datos, nombre: e.target.value })}
                  className={campo}
                />
              </label>

              <fieldset>
                <legend className="text-[13px] font-semibold">¿Cómo lo recibes?</legend>
                <div className={`mt-1.5 grid gap-2 ${soloRetiro ? "grid-cols-1" : "grid-cols-2"}`}>
                  {(
                    [
                      ["retiro", "Retiro en el local"],
                      ["domicilio", "Entrega a domicilio"],
                    ] as const
                  ).filter(([valor]) => !soloRetiro || valor === "retiro").map(([valor, etiqueta]) => (
                    <label
                      key={valor}
                      className={`flex cursor-pointer items-center gap-2 rounded-[10px] border px-3 py-2.5 text-sm ${
                        datos.entrega === valor ? "border-(--acento) bg-(--acento-suave) font-semibold" : "border-borde"
                      }`}
                    >
                      <input
                        type="radio"
                        name="entrega"
                        checked={datos.entrega === valor}
                        onChange={() => setDatos({ ...datos, entrega: valor })}
                        className="accent-(--acento)"
                      />
                      {etiqueta}
                    </label>
                  ))}
                </div>
              </fieldset>
              {datos.entrega === "domicilio" && delivery.condiciones && <p className="text-xs text-muted">{delivery.condiciones}</p>}

              {datos.entrega === "domicilio" && (
                <label className="block text-[13px] font-semibold">
                  Dirección de entrega
                  <input
                    required
                    maxLength={200}
                    autoComplete="street-address"
                    value={datos.direccion}
                    onChange={(e) => setDatos({ ...datos, direccion: e.target.value })}
                    className={campo}
                  />
                </label>
              )}

              <label className="block text-[13px] font-semibold">
                Notas (opcional)
                <textarea
                  rows={2}
                  maxLength={300}
                  value={datos.notas}
                  onChange={(e) => setDatos({ ...datos, notas: e.target.value })}
                  className={campo}
                />
              </label>
            </div>

            <p className="px-1 text-xs leading-relaxed text-muted">
              Al enviar, se abrirá WhatsApp con tu pedido ya escrito para que {negocio.nombre} lo confirme.
            </p>
          </div>

          <div className="border-t border-borde bg-card px-5 pt-3.5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
            {quitado && pedidoAbierto && <div className="mb-3">{avisoQuitar}</div>}
            {puedePedir ? (
              <button
                type="submit"
                disabled={enviando}
                className="flex w-full items-center justify-center gap-2.5 rounded-[14px] bg-exito p-[15px] text-[15px] font-semibold text-white disabled:opacity-70"
              >
                <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="currentColor"><path d="M12.04 2c-5.5 0-9.96 4.46-9.96 9.96 0 1.76.46 3.4 1.26 4.83L2 22l5.34-1.29a9.9 9.9 0 0 0 4.7 1.19h.01c5.5 0 9.96-4.46 9.96-9.96S17.54 2 12.04 2Zm5.8 14.1c-.24.68-1.4 1.3-1.94 1.38-.5.08-1.13.11-1.82-.11a16 16 0 0 1-1.66-.61c-2.93-1.27-4.84-4.2-4.99-4.4-.15-.19-1.2-1.6-1.2-3.05s.75-2.16 1.02-2.45c.26-.29.58-.36.77-.36h.55c.18 0 .42-.03.64.5.24.58.82 2 .89 2.15.08.15.13.32.02.51-.1.19-.15.31-.3.48-.15.17-.31.38-.44.51-.15.15-.3.31-.13.6.17.3.77 1.28 1.66 2.08 1.14 1.02 2.1 1.34 2.4 1.5.3.15.47.13.64-.08.18-.2.75-.87.95-1.17.2-.3.4-.25.68-.15.28.1 1.77.83 2.07.98.3.15.5.22.57.35.08.13.08.75-.16 1.43Z" /></svg>
                {enviando ? "Abriendo WhatsApp…" : "Enviar pedido por WhatsApp"}
              </button>
            ) : (
              <p className="rounded-[10px] bg-surface p-3 text-sm text-muted">
                Este local todavía no tiene WhatsApp configurado para recibir pedidos.
              </p>
            )}
          </div>
        </form>
      </dialog>
    </>
  );
}
