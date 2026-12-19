"use client";

import { useRef, useState, type PointerEvent, type ReactNode } from "react";

type Gesto = {
  id: number;
  x: number;
  y: number;
  direccion?: "izquierda" | "otra";
};

export function LineaDeslizable({ nombre, quitar, children }: {
  nombre: string;
  quitar: () => void;
  children: ReactNode;
}) {
  const gesto = useRef<Gesto | null>(null);
  const arrastrado = useRef(false);
  const quitando = useRef(false);
  const contenido = useRef<HTMLDivElement>(null);
  const [distancia, setDistancia] = useState(0);

  function empezar(e: PointerEvent<HTMLLIElement>) {
    if (quitando.current || !e.isPrimary || e.button !== 0 || window.matchMedia("(min-width: 64rem)").matches) return;
    gesto.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
    arrastrado.current = false;
  }

  function mover(e: PointerEvent<HTMLLIElement>) {
    const inicio = gesto.current;
    if (!inicio || inicio.id !== e.pointerId) return;
    const dx = e.clientX - inicio.x;
    const dy = Math.abs(e.clientY - inicio.y);
    if (!inicio.direccion && Math.max(Math.abs(dx), dy) > 12) {
      inicio.direccion = -dx > dy * 1.4 ? "izquierda" : "otra";
      arrastrado.current = true;
      // En pantallas táctiles el navegador ya captura el puntero en el elemento tocado.
      // Transferir esa captura a la línea dispara lostpointercapture en el hijo.
      if (inicio.direccion === "izquierda" && e.pointerType !== "touch") {
        e.currentTarget.setPointerCapture(e.pointerId);
      }
    }
    if (inicio.direccion === "izquierda") setDistancia(Math.max(0, Math.min(-dx, 130)));
  }

  function cancelar() {
    gesto.current = null;
    if (!quitando.current) setDistancia(0);
  }

  async function quitarConSalida(linea: HTMLLIElement) {
    if (quitando.current) return;
    quitando.current = true;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !contenido.current) {
      quitar();
      return;
    }

    const tarjeta = contenido.current;
    const inicio = getComputedStyle(tarjeta).transform;
    try {
      await tarjeta.animate(
        [{ transform: inicio }, { transform: "translateX(-100%)" }],
        { duration: 145, easing: "ease-out", fill: "forwards" },
      ).finished;
      if (!linea.isConnected) return;

      await linea.animate(
        [
          { height: `${linea.getBoundingClientRect().height}px`, paddingBottom: getComputedStyle(linea).paddingBottom },
          { height: "0px", paddingBottom: "0px" },
        ],
        { duration: 145, easing: "ease-in-out", fill: "forwards" },
      ).finished;
    } catch {
      // Si el navegador interrumpe la animación, la acción confirmada sigue valiendo.
    } finally {
      if (linea.isConnected) quitar();
    }
  }

  function terminar(e: PointerEvent<HTMLLIElement>) {
    const inicio = gesto.current;
    if (!inicio || inicio.id !== e.pointerId) return;
    const distanciaX = inicio.x - e.clientX;
    const distanciaY = Math.abs(e.clientY - inicio.y);
    const umbral = Math.min(76, e.currentTarget.clientWidth * 0.25);
    if (inicio.direccion === "izquierda" && distanciaX >= umbral && distanciaX > distanciaY * 1.4) {
      gesto.current = null;
      void quitarConSalida(e.currentTarget);
    } else {
      cancelar();
    }
  }

  return (
    <li
      className="relative overflow-hidden pb-2.5 last:pb-0 max-lg:[touch-action:pan-y_pinch-zoom] max-lg:select-none"
      onPointerDown={empezar}
      onPointerMove={mover}
      onPointerUp={terminar}
      onPointerCancel={cancelar}
      onPointerLeave={(e) => {
        if (e.pointerType !== "touch" && !e.currentTarget.hasPointerCapture(e.pointerId)) cancelar();
      }}
      onLostPointerCapture={(e) => {
        if (e.target === e.currentTarget) cancelar();
      }}
      onDragStart={(e) => { if (gesto.current) e.preventDefault(); }}
      onClickCapture={(e) => {
        if (!quitando.current && (!arrastrado.current || e.detail === 0)) return;
        e.preventDefault();
        e.stopPropagation();
        arrastrado.current = false;
      }}
    >
      <div className="relative overflow-hidden rounded-[14px] bg-red-700">
        <div aria-hidden="true" className="absolute inset-0 flex items-center justify-end pr-4 text-sm font-semibold text-white">
          Quitar
        </div>
        <div
          ref={contenido}
          className={`relative flex items-center gap-3 rounded-[14px] border border-borde bg-card p-3 max-[280px]:grid ${distancia === 0 ? "motion-safe:transition-transform motion-safe:duration-150" : ""}`}
          style={{ transform: distancia ? `translateX(-${distancia}px)` : undefined }}
        >
          {children}
          <button
            type="button"
            className="sr-only focus:not-sr-only focus:absolute focus:right-2 focus:bottom-2 focus:rounded-lg focus:bg-card focus:p-2"
            onClick={(e) => {
              e.currentTarget.closest("dialog")?.focus({ preventScroll: true });
              const linea = e.currentTarget.closest("li");
              if (linea) void quitarConSalida(linea);
            }}
          >
            Quitar {nombre} del pedido
          </button>
        </div>
      </div>
    </li>
  );
}
