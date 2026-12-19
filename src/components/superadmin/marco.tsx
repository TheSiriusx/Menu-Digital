import type { ReactNode } from "react";
import { AvisoInstalar } from "@/components/pwa/aviso-instalar";
import { cerrarSesion } from "@/app/admin/actions";
import { guardarTemaSuperadmin } from "@/app/superadmin/tema";
import { Icono } from "@/components/iconos";
import { Migas, NavInferior, NavLateral } from "@/components/superadmin/nav";
import { Logo } from "@/components/brand/Logo";
import { FIRMA } from "@/lib/marca";

function Marca() {
  return (
    <div className="flex items-center gap-1 max-[280px]:flex-wrap">
      <Logo variant="imagotipo" width={112} />
      <span className="rounded-brand-sm bg-deep px-2 py-0.5 text-[11px] font-bold text-accent">Super admin</span>
    </div>
  );
}

function AccionesSesion({ temaClaro, className = "" }: { temaClaro: boolean; className?: string }) {
  return (
    <div className={`flex shrink-0 items-center justify-between gap-1 ${className}`}>
      <form action={cerrarSesion}>
        <button type="submit" className="flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-[13px] font-medium text-danger hover:bg-danger/10">
          <Icono nombre="salir" tamano={18} />
          Salir
        </button>
      </form>
      <form action={guardarTemaSuperadmin}>
        <input type="hidden" name="tema" value={temaClaro ? "sistema" : "claro"} />
        <button
          type="submit"
          aria-label="Modo claro"
          aria-pressed={temaClaro}
          title={temaClaro ? "Volver al tema del dispositivo" : "Activar modo claro"}
          className="flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-xl border border-line px-2 text-[13px] font-medium text-ink hover:bg-surface-100 aria-pressed:text-brand-text"
        >
          <Icono nombre="sol" tamano={18} />
          <span className="hidden sm:inline">Modo claro</span>
        </button>
      </form>
    </div>
  );
}

// Armazón del super admin («Warm Culinary Modernism»). Computadora: barra lateral blanca de 260 px y migas
// arriba. Celular: barra superior con la marca y pestañas fijas abajo.
export function MarcoSuperadmin({ locales, temaClaro, children }: { locales: number; temaClaro: boolean; children: ReactNode }) {
  return (
    <div className={`tema-operacion flex min-h-dvh flex-1 bg-surface-100 text-ink ${temaClaro ? "light" : ""}`}>
      <aside className="sticky top-0 hidden h-dvh w-[260px] shrink-0 flex-col justify-between border-r border-line bg-surface-200 px-4 py-6 lg:flex print:hidden">
        <div className="flex flex-col gap-7">
          <div className="px-2"><Marca /></div>
          <NavLateral locales={locales} />
        </div>
        <div className="flex flex-col gap-4">
          <AccionesSesion temaClaro={temaClaro} />
          <p className="text-center text-caption text-ink-muted">{FIRMA}</p>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-line bg-surface-100/85 px-4 backdrop-blur-xl lg:px-8 print:hidden max-[280px]:static max-[280px]:h-auto max-[280px]:flex-wrap max-[280px]:py-2">
          <div className="lg:hidden"><Marca /></div>
          <div className="hidden min-w-0 lg:block"><Migas /></div>
          <AccionesSesion temaClaro={temaClaro} className="lg:hidden" />
        </header>
        <main className="flex-1 px-4 pt-6 pb-28 lg:px-8 lg:pt-8 lg:pb-16">
          <div className="mx-auto max-w-[1440px]">
            <AvisoInstalar className="mb-6 print:hidden" />
            {children}
          </div>
        </main>
      </div>

      <NavInferior locales={locales} />
    </div>
  );
}

// Encabezado de cada página: título, contador opcional, descripción y acciones a la derecha.
export function EncabezadoPagina({ titulo, etiqueta, descripcion, acciones }: { titulo: string; etiqueta?: string; descripcion?: string; acciones?: ReactNode }) {
  return (
    <div className="mb-7 flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
      <div className="max-w-2xl">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-screen">{titulo}</h1>
          {etiqueta && (
            <span className="inline-flex items-center gap-1.5 rounded-brand-sm bg-surface-200 px-3 py-0.5 text-xs font-semibold text-ink-muted">
              <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-brand" />
              {etiqueta}
            </span>
          )}
        </div>
        {descripcion && <p className="mt-1.5 text-sm text-ink-muted">{descripcion}</p>}
      </div>
      {acciones && <div className="flex flex-wrap items-center gap-3">{acciones}</div>}
    </div>
  );
}

// Tarjeta del sistema: surface-200 con la forma de marca y borde fino (sin sombra).
export const tarjetaSa = "rounded-brand border border-line bg-surface-200";
