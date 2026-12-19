"use client";

import { useEffect, useRef, useState } from "react";

export function TabsCategorias({ categorias, activaMovil, onSeleccionMovil }: {
  categorias: { id: string; nombre: string }[];
  activaMovil?: string;
  onSeleccionMovil: (id: string) => void;
}) {
  const [activaEscritorio, setActivaEscritorio] = useState(categorias[0]?.id ?? "");
  const [escritorio, setEscritorio] = useState(false);
  const activa = escritorio ? activaEscritorio : activaMovil;
  const botones = useRef(new Map<string, HTMLAnchorElement>());
  const barra = useRef<HTMLElement>(null);

  useEffect(() => {
    const ancho = window.matchMedia("(min-width: 64rem)");
    function actualizar() { setEscritorio(ancho.matches); }
    const inicio = requestAnimationFrame(actualizar);
    ancho.addEventListener("change", actualizar);
    return () => {
      cancelAnimationFrame(inicio);
      ancho.removeEventListener("change", actualizar);
    };
  }, []);

  useEffect(() => {
    if (!escritorio) return;
    const secciones = categorias
      .map((c) => document.getElementById(`cat-${c.id}`))
      .filter((s): s is HTMLElement => s !== null);
    const observador = new IntersectionObserver(
      (entradas) => {
        const visible = entradas.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (visible) setActivaEscritorio(visible.target.id.replace(/^cat-/, ""));
      },
      { rootMargin: "-30% 0px -60% 0px" },
    );
    secciones.forEach((s) => observador.observe(s));
    return () => observador.disconnect();
  }, [categorias, escritorio]);

  useEffect(() => {
    const boton = botones.current.get(activa ?? "");
    const nav = barra.current;
    if (boton && nav) nav.scrollTo({ left: nav.scrollLeft + boton.getBoundingClientRect().left - nav.getBoundingClientRect().left - nav.offsetWidth / 2 + boton.offsetWidth / 2, behavior: "smooth" });
  }, [activa]);

  return (
    <div className="sticky top-0 z-10 bg-background/95 backdrop-blur">
      <nav
        ref={barra}
        aria-label="Categorías"
        className="flex gap-2 overflow-x-auto px-5 pt-3 pb-1.5 lg:px-0 lg:pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {categorias.map((c) => (
          <a
            key={c.id}
            ref={(el) => {
              if (el) botones.current.set(c.id, el);
            }}
            href={`#cat-${c.id}`}
            onClick={(evento) => {
              if (evento.metaKey || evento.ctrlKey || evento.shiftKey || evento.altKey) return;
              if (window.matchMedia("(min-width: 64rem)").matches) {
                setActivaEscritorio(c.id);
              } else {
                evento.preventDefault();
                onSeleccionMovil(c.id);
              }
            }}
            aria-current={activa === c.id ? "true" : undefined}
            className={`shrink-0 rounded-full border px-5 py-2.5 text-caption font-semibold transition-colors lg:px-6 ${
              activa === c.id ? "border-(--acento) bg-(--acento) text-(--sobre-acento)" : "border-borde bg-card text-foreground"
            }`}
          >
            {c.nombre}
          </a>
        ))}
      </nav>
      <p className="flex items-center gap-1.5 px-5 pb-2 text-[11px] text-muted lg:hidden">
        <span aria-hidden="true">↔</span>
        Desliza sobre los platos para cambiar de categoría
      </p>
    </div>
  );
}
