"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Icono } from "@/components/iconos";

// Abre el panel «Nuevo local» (un <details> del servidor) y lleva el foco al nombre. Lo usan el botón del
// encabezado y la tarjeta «Agregar un nuevo local».
export function AbrirNuevoLocal({ className, children }: { className: string; children: ReactNode }) {
  return (
    <button
      type="button"
      className={className}
      onClick={() => {
        const panel = document.getElementById("panel-nuevo-local") as HTMLDetailsElement | null;
        if (!panel) return;
        panel.open = true;
        panel.scrollIntoView({ behavior: "smooth", block: "start" });
        setTimeout(() => panel.querySelector<HTMLInputElement>("input[name=nombre]")?.focus(), 300);
      }}
    >
      {children}
    </button>
  );
}

// Minúsculas y sin tildes (igual que `paraBuscar` en el servidor), para buscar «panaderia» y hallar «Panadería».
const normalizar = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

const ESTADOS = [
  { valor: "todos", texto: "Todos los estados" },
  { valor: "activos", texto: "Activos" },
  { valor: "pausados", texto: "Pausados" },
  { valor: "whatsapp-pendiente", texto: "WhatsApp pendiente" },
  { valor: "sin-dueno", texto: "Sin dueño" },
];

// Buscador, filtro por estado y vista tarjetas/lista. Las tarjetas las pinta el servidor: aquí solo se ocultan
// las que no coinciden (por sus atributos data-buscar y data-filtros) y se cambia la grilla.
export function FiltroLocales({ children, total }: { children: ReactNode; total: number }) {
  const [texto, setTexto] = useState("");
  const [estado, setEstado] = useState("todos");
  const [vista, setVista] = useState<"tarjetas" | "lista">("lista");
  const caja = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const raiz = caja.current;
    if (!raiz) return;
    const q = normalizar(texto);
    let visibles = 0;
    raiz.querySelectorAll<HTMLElement>("[data-local]").forEach((el) => {
      const coincide = (!q || (el.dataset.buscar ?? "").includes(q)) && (estado === "todos" || (el.dataset.filtros ?? "").split(" ").includes(estado));
      el.hidden = !coincide;
      if (coincide) visibles++;
    });
    const vacio = raiz.querySelector<HTMLElement>("[data-sin-resultados]");
    if (vacio) vacio.hidden = visibles > 0;
    const contador = raiz.querySelector<HTMLElement>("[data-coincidencias]");
    if (contador) contador.textContent = `${visibles} de ${total} ${total === 1 ? "local" : "locales"}`;
  }, [texto, estado, total, children]);

  const botonVista = (v: "tarjetas" | "lista", titulo: string, icono: "cuadricula" | "lista") => (
    <button
      type="button"
      title={titulo}
      aria-label={titulo}
      aria-pressed={vista === v}
      onClick={() => setVista(v)}
      className={`flex h-11 w-11 items-center justify-center rounded-md transition-colors ${vista === v ? "bg-brand text-accent" : "text-ink-muted hover:text-ink"}`}
    >
      <Icono nombre={icono} tamano={18} />
    </button>
  );

  return (
    <div ref={caja}>
      <div className="mb-6 flex flex-col gap-3 rounded-2xl border border-line bg-surface-200 p-3 md:flex-row md:items-center">
        <label className="relative flex-1 md:max-w-md">
          <span className="sr-only">Buscar local</span>
          <Icono nombre="buscar" tamano={18} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-ink-muted" />
          <input
            type="search"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder="Buscar por nombre, enlace o teléfono…"
            className="w-full rounded-[10px] border border-transparent bg-surface-100 py-2 pr-4 pl-10 text-base outline-none placeholder:text-ink-muted focus:border-brand focus:bg-surface-200 focus:ring-3 focus:ring-brand-text/15"
          />
        </label>
        <div className="flex items-center gap-3 max-[280px]:flex-wrap">
          <label className="relative min-w-0 flex-1 md:flex-none max-[280px]:basis-full">
            <span className="sr-only">Filtrar por estado</span>
            <select
              value={estado}
              onChange={(e) => setEstado(e.target.value)}
              className="w-full appearance-none rounded-[10px] border border-transparent bg-surface-100 py-2 pr-9 pl-3 text-base font-semibold outline-none focus:border-brand focus:ring-3 focus:ring-brand-text/15"
            >
              {ESTADOS.map((e) => <option key={e.valor} value={e.valor}>{e.texto}</option>)}
            </select>
            <Icono nombre="chevron" tamano={16} className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 rotate-90 text-ink-muted" />
          </label>
          <div className="flex items-center gap-1 rounded-lg bg-surface-100 p-1">
            {botonVista("tarjetas", "Vista en tarjetas", "cuadricula")}
            {botonVista("lista", "Vista en lista", "lista")}
          </div>
        </div>
      </div>
      {(texto || estado !== "todos") && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-sm text-ink-muted">
          <p role="status" data-coincidencias />
          <button type="button" className="min-h-11 rounded-lg px-3 font-semibold text-brand-text hover:bg-surface-200" onClick={() => {
            setTexto("");
            setEstado("todos");
          }}>Limpiar filtros</button>
        </div>
      )}
      <div data-vista={vista} className="group/locales">{children}</div>
    </div>
  );
}
