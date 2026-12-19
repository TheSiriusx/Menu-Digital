import { formatBs, formatUsd, usdToBs } from "@/lib/precios";
import type { Producto } from "@/types/menu";

// Selector de cantidad: «−» (borde), cantidad y «+» (acento). `compacto` para la pantalla del pedido.
export function Cantidad({
  nombre,
  cantidad,
  onCambiar,
  compacto = false,
}: {
  nombre: string;
  cantidad: number;
  onCambiar: (delta: number) => void;
  compacto?: boolean;
}) {
  const tam = compacto ? "h-7 w-7 text-base" : "h-8 w-8 text-lg";
  return (
    <div className="flex shrink-0 items-center gap-2.5">
      <button
        type="button"
        className={`flex ${tam} items-center justify-center rounded-full border border-borde bg-card leading-none text-foreground`}
        aria-label={`Quitar uno de ${nombre}`}
        onClick={() => onCambiar(-1)}
      >
        −
      </button>
      <span className="min-w-4 text-center text-sm font-semibold tabular-nums" aria-live="polite">
        {cantidad}
      </span>
      <button
        type="button"
        className={`flex ${tam} items-center justify-center rounded-full bg-(--acento) leading-none text-(--sobre-acento)`}
        aria-label={`Agregar uno de ${nombre}`}
        onClick={() => onCambiar(1)}
      >
        +
      </button>
    </div>
  );
}

// Miniatura: la foto del producto, o su inicial sobre un tono suave.
export function Miniatura({ producto, tam, apagada = false }: { producto: Producto; tam: string; apagada?: boolean }) {
  return producto.foto_url ? (
    // <img> a propósito: las fotos ya llegan reducidas a 480 px (ver subir-imagen.tsx).
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={producto.foto_url}
      alt={producto.nombre}
      loading="lazy"
      onError={(e) => { e.currentTarget.style.display = "none"; }}
      className={`${tam} shrink-0 rounded-xl object-cover ${apagada ? "grayscale" : ""}`}
    />
  ) : (
    <div
      aria-hidden="true"
      className={`${tam} flex shrink-0 items-center justify-center rounded-xl bg-surface font-display text-2xl font-semibold text-muted`}
    >
      {producto.nombre.charAt(0).toUpperCase()}
    </div>
  );
}

export function ProductoCard({
  producto,
  tasaBs,
  cantidad,
  onCambiar,
  desde = false,
  onAbrirFicha,
}: {
  producto: Producto;
  tasaBs: number;
  cantidad: number;
  onCambiar?: (delta: number) => void;
  onAbrirFicha?: (tarjeta: HTMLLIElement) => void;
  desde?: boolean;
}) {
  const agotado = !producto.disponible;
  const botonFicha = desde && !agotado;
  const abrir = (boton: HTMLButtonElement) => {
    const tarjeta = boton.closest("li");
    if (tarjeta) onAbrirFicha?.(tarjeta);
  };

  return (
    <li className={`flex min-h-[104px] items-center gap-3 rounded-[18px] border border-borde bg-card p-2 lg:min-h-0 lg:flex-col lg:items-stretch lg:gap-1.5 lg:p-2.5 ${agotado ? "opacity-55" : ""} ${onAbrirFicha ? "relative" : ""}`}>
      {producto.foto_url && <Miniatura producto={producto} tam="h-[88px] w-[88px] lg:aspect-square lg:h-auto lg:w-full" apagada={agotado} />}
      <div className="min-w-0 flex-1 lg:px-1">
        <h3 className="font-display text-[17px] font-semibold leading-[1.15] lg:text-[15px] lg:leading-snug">{producto.nombre}</h3>
        {producto.descripcion && <p className="mt-0.5 line-clamp-2 text-[12.5px] leading-snug text-muted">{producto.descripcion}</p>}
        {(!desde || !agotado) && <p className="mt-1.5 flex flex-wrap items-baseline gap-x-1.5">
          <span className="text-[14.5px] font-semibold text-(--acento-texto) tabular-nums">{desde ? "Desde " : ""}{formatUsd(producto.precio_usd)}</span>
          {tasaBs > 0 && <span className="text-xs text-muted tabular-nums">{formatBs(usdToBs(producto.precio_usd, tasaBs))}</span>}
        </p>}
      </div>

      {onAbrirFicha && !botonFicha && (
        <button type="button" aria-label={`Ver detalles de ${producto.nombre}`} aria-haspopup="dialog"
          onClick={(e) => abrir(e.currentTarget)} className="absolute inset-0 cursor-pointer rounded-[18px]" />
      )}
      {agotado ? (
        <span className="shrink-0 rounded-full bg-surface px-2.5 py-1.5 text-[11px] font-semibold text-muted">Agotado</span>
      ) : cantidad > 0 ? (
        <div className="relative"><Cantidad nombre={producto.nombre} cantidad={cantidad} onCambiar={(delta) => onCambiar?.(delta)} /></div>
      ) : (
        <button
          type="button"
          onClick={(e) => botonFicha ? abrir(e.currentTarget) : onCambiar?.(1)}
          aria-label={botonFicha ? `Elegir tamaño de ${producto.nombre}` : `Agregar ${producto.nombre}`}
          aria-haspopup={botonFicha ? "dialog" : undefined}
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-(--acento) text-2xl leading-none text-(--sobre-acento) lg:h-8 lg:w-8 lg:self-end lg:text-xl ${botonFicha ? "after:absolute after:inset-0 after:rounded-[18px] focus-visible:after:outline-2 focus-visible:after:outline-(--acento-texto)" : "relative"}`}
        >
          +
        </button>
      )}
    </li>
  );
}
