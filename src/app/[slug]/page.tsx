import type { CSSProperties } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Logo } from "@/components/brand/Logo";
import { ContarVisita } from "@/components/contar-visita";
import { MenuPedido } from "@/components/menu-pedido";
import { variablesAcento } from "@/lib/color";
import { estadoLocal } from "@/lib/horario";
import { MARCA } from "@/lib/marca";
import { getMenuBySlug } from "@/lib/menu";
import { formatBs } from "@/lib/precios";
import { urlDelMenu } from "@/lib/qr";
import { urlBase } from "@/lib/sitio";

// Los cambios de precio/tasa hechos en la base de datos se ven en la página en ≤ 60 s.
export const revalidate = 60;

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const menu = await getMenuBySlug(slug);
  if (!menu) return { title: "Menú no encontrado" };

  const { nombre } = menu.negocio;
  const title = `${nombre} | ${MARCA}`;
  const description = menu.negocio.activo
    ? `Mira el menú de ${nombre} y haz tu pedido por WhatsApp.`
    : `El menú de ${nombre} no está disponible por ahora.`;

  return {
    title: { absolute: title },
    description,
    openGraph: { title, description, siteName: MARCA, url: await urlDelMenu(slug), type: "website", locale: "es_VE" },
  };
}

// Pie discreto «Hecho con» + imagotipo de Pidelo, con enlace a la portada (dirección pública configurada).
// Es lo único de Pidelo en el menú: el resto lleva el color y el logo del local.
async function PieMarca() {
  const base = await urlBase();
  return (
    <footer className="mt-4 flex justify-center">
      <a href={base} aria-label={`Hecho con ${MARCA}`} className="flex flex-col items-center rounded-lg text-xs text-muted hover:text-foreground">
        <span aria-hidden="true">Hecho con</span>
        <Logo variant="imagotipo" width={112} alt="" className="p-[7px]! [&>img]:w-[88px]!" />
      </a>
    </footer>
  );
}

function Insignia({ nombre, logo }: { nombre: string; logo: string | null }) {
  return logo ? (
    // Los logos se reducen a 256 px al subirlos (ver subir-imagen.tsx).
    // eslint-disable-next-line @next/next/no-img-element
    <img src={logo} alt="" width={44} height={44} className="h-11 w-11 shrink-0 rounded-full object-cover" />
  ) : (
    <div
      aria-hidden="true"
      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-(--acento) text-base font-semibold text-(--sobre-acento)"
    >
      {iniciales(nombre)}
    </div>
  );
}

// «Panadería Nueva Victoria» -> «NV» (sin palabras genéricas del rubro).
function iniciales(nombre: string): string {
  const palabras = nombre.split(/\s+/).filter((p) => p && !/^(panader[ií]a|pasteler[ií]a|caf[eé]|la|el|los|las|de|del)$/i.test(p));
  return (palabras.length ? palabras : nombre.split(/\s+/)).slice(0, 2).map((p) => p.charAt(0).toUpperCase()).join("");
}

export default async function MenuPage({ params }: Props) {
  const { slug } = await params;
  const menu = await getMenuBySlug(slug);
  if (!menu) notFound();

  const { negocio, categorias, sinCategoria } = menu;
  const estilo = variablesAcento(negocio.color) as CSSProperties;

  if (!negocio.activo) {
    return (
      <main style={estilo} className="flex flex-1 flex-col items-center justify-center gap-4 px-6 py-20 text-center">
        <Insignia nombre={negocio.nombre} logo={negocio.logo_url} />
        <h1 className="text-screen wrap-anywhere">{negocio.nombre}</h1>
        <p className="max-w-xs text-muted">Menú temporalmente no disponible. Vuelve a intentarlo más tarde.</p>
        <PieMarca />
      </main>
    );
  }

  const etiquetaTasa = negocio.tasa_modo === "bcv" ? "Tasa BCV" : "Tasa del día";
  const estado = menu.horario ? estadoLocal(menu.horario) : null;

  return (
    <div style={estilo} className="mx-auto w-full max-w-[1440px] flex-1">
      <ContarVisita slug={negocio.slug} />
      <div aria-hidden="true" className="hidden h-36 overflow-hidden bg-[color-mix(in_srgb,var(--acento)_12%,var(--background))] lg:block xl:h-44">
        {negocio.portada_url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={negocio.portada_url} alt="" className="h-full w-full object-cover" />
        )}
      </div>
      <header className="px-4 pt-6 pb-2 sm:px-5 lg:px-8 lg:pt-6">
        <div className="flex items-start justify-between gap-4 border-b border-borde pb-4">
          <div className="flex min-w-0 flex-1 flex-row-reverse items-start justify-between gap-3 sm:flex-row sm:items-center sm:justify-start sm:gap-4">
            <Insignia nombre={negocio.nombre} logo={negocio.logo_url} />
            <div className="min-w-0">
            <h1 className="text-screen wrap-anywhere text-(--acento-texto)">{negocio.nombre}</h1>
            {negocio.descripcion && <p className="mt-1.5 text-sm text-muted">{negocio.descripcion}</p>}
            {estado ? (
              <p className="mt-1.5 flex items-center gap-1.5 text-caption text-muted">
                <span aria-hidden="true" className={`h-[7px] w-[7px] rounded-full ${estado.abierto ? "bg-exito" : "bg-muted"}`} />
                {estado.texto}
              </p>
            ) : (
              negocio.horario && <p className="mt-1.5 text-caption text-muted">{negocio.horario}</p>
            )}
            </div>
          </div>
          {negocio.tasa_bs > 0 && <p className="hidden pt-2 text-right text-caption text-muted tabular-nums sm:block">{etiquetaTasa}<br />{formatBs(negocio.tasa_bs)} por $1</p>}
        </div>
        {negocio.tasa_bs > 0 && (
          <p className="mt-3 text-caption text-muted tabular-nums sm:hidden">{etiquetaTasa}: {formatBs(negocio.tasa_bs)} por $1</p>
        )}
      </header>
      <div
        data-portada-movil
        aria-hidden="true"
        className="mx-4 mt-2 mb-1 aspect-[2.8/1] overflow-hidden rounded-[20px] bg-[color-mix(in_srgb,var(--acento)_12%,var(--background))] sm:mx-5 lg:hidden"
      >
        {negocio.portada_url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={negocio.portada_url} alt="" className="h-full w-full object-cover" />
        )}
      </div>

      <MenuPedido
        negocio={{
          slug: negocio.slug,
          nombre: negocio.nombre,
          telefono_whatsapp: negocio.telefono_whatsapp,
          tasa_bs: negocio.tasa_bs,
        }}
        etiquetaTasa={etiquetaTasa}
        categorias={categorias}
        grupos={menu.grupos}
        sinCategoria={sinCategoria}
        soloRetiro={menu.soloRetiro}
        delivery={menu.delivery}
        pie={<PieMarca />}
      />
    </div>
  );
}
