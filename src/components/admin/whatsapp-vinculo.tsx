"use client";

import { botonPrimario } from "@/components/admin/estilos";
import { useCallback, useEffect, useRef, useState } from "react";
import { consultarWhatsApp, pedirQR, type EstadoVinculo } from "@/app/admin/whatsapp/actions";

const ESTADOS = {
  conectado: { texto: "Conectado", clase: "bg-brand text-accent" },
  conectando: { texto: "Conectando…", clase: "bg-accent text-deep" },
  desconectado: { texto: "Desconectado", clase: "bg-danger/10 text-danger" },
  desconocido: { texto: "Estado desconocido", clase: "bg-surface-100 text-ink-muted" },
  sin_instancia: { texto: "Sin cuenta de WhatsApp", clase: "bg-surface-100 text-ink-muted" },
  no_configurado: { texto: "No configurado", clase: "bg-surface-100 text-ink-muted" },
} as const;

const CADA_CONSULTA_MS = 6000; // estado, con la pantalla abierta
const CADA_CONSULTA_QR_MS = 3000; // estado, mientras se escanea
const RENOVAR_QR_MS = 25000; // el QR caduca a los pocos segundos: se pide otro solo

// Muestra si el WhatsApp del local está vinculado y deja (re)vincularlo escaneando un QR, sin ayuda de nadie.
export function WhatsAppVinculo({ negocioId, soloAviso = false }: { negocioId: string; soloAviso?: boolean }) {
  const [vinculo, setVinculo] = useState<EstadoVinculo | null>(null);
  const [escaneando, setEscaneando] = useState(false);
  const [qr, setQr] = useState<{ imagen: string | null; codigo: string | null } | null>(null);
  const [cargando, setCargando] = useState(false);
  const consultando = useRef(false); // el sondeo del estado no se solapa consigo mismo
  const renovando = useRef(false); // ni la renovación del QR: pero una no bloquea a la otra

  const datos = useCallback(() => {
    const d = new FormData();
    d.append("negocio", negocioId);
    return d;
  }, [negocioId]);

  const actualizarVinculo = useCallback((r: EstadoVinculo) => {
    // Un fallo de consulta no confirma que se haya recuperado la conexión.
    setVinculo((anterior) => soloAviso && !r.estado ? { ...r, estado: anterior?.estado } : r);
    if (r.estado === "conectado") {
      setEscaneando(false);
      setQr(null);
    }
  }, [soloAviso]);

  const consultar = useCallback(async () => {
    if (consultando.current || renovando.current || document.visibilityState === "hidden") return;
    consultando.current = true;
    try {
      actualizarVinculo(await consultarWhatsApp(datos()));
    } catch {
      // Sin red o la página se está cerrando: se reintenta en el próximo ciclo, sin dejar un error suelto.
    } finally {
      consultando.current = false;
    }
  }, [actualizarVinculo, datos]);

  const renovarQR = useCallback(async () => {
    if (renovando.current) return;
    renovando.current = true;
    setCargando(true);
    try {
      const r = await pedirQR(datos());
      actualizarVinculo(r);
      if (r.estado !== "conectado") {
        setQr({ imagen: r.qr ?? null, codigo: r.codigo ?? null });
      }
    } catch {
      // Igual: el QR se vuelve a pedir en el próximo ciclo.
    } finally {
      renovando.current = false;
      setCargando(false);
    }
  }, [actualizarVinculo, datos]);

  // Estado al abrir y cada pocos segundos mientras la pantalla está a la vista.
  useEffect(() => {
    const primera = setTimeout(() => void consultar(), 0);
    const t = setInterval(() => void consultar(), escaneando ? CADA_CONSULTA_QR_MS : CADA_CONSULTA_MS);
    return () => {
      clearTimeout(primera);
      clearInterval(t);
    };
  }, [consultar, escaneando]);

  // Mientras se escanea, el QR se renueva solo.
  useEffect(() => {
    if (!escaneando) return;
    const t = setInterval(() => void renovarQR(), RENOVAR_QR_MS);
    return () => clearInterval(t);
  }, [escaneando, renovarQR]);

  const estado = vinculo?.estado ?? "desconocido";
  const etiqueta = ESTADOS[estado];
  const puedeVincular = estado === "desconectado" || estado === "desconocido" || estado === "conectando";

  if (soloAviso && estado !== "desconectado" && estado !== "conectando" && !escaneando) return null;

  function empezar() {
    setEscaneando(true);
    void renovarQR();
  }

  return (
    <div
      data-aviso-whatsapp={soloAviso ? "" : undefined}
      className={soloAviso ? "mb-5 rounded-2xl border border-danger/25 bg-surface-200 p-4" : undefined}
    >
      <div className="flex flex-wrap items-center gap-3">
        {soloAviso ? (
          <div className="min-w-0 flex-1 basis-48">
            {escaneando ? (
              <p className="text-body font-semibold">Reconecta WhatsApp</p>
            ) : (
              <div role="alert">
                <p className="text-body font-semibold text-danger">{estado === "conectando" ? "WhatsApp pendiente de vincular" : "WhatsApp desconectado"}</p>
                <p className="mt-1 text-sm text-ink-muted">Reconéctalo para que el asistente vuelva a registrar los pedidos que llegan por WhatsApp.</p>
              </div>
            )}
          </div>
        ) : (
          <span data-estado-whatsapp={estado} className={`rounded-full px-3 py-1 text-sm font-medium ${etiqueta.clase}`}>
            {vinculo ? etiqueta.texto : "Consultando…"}
          </span>
        )}
        {puedeVincular && (soloAviso || vinculo?.ok !== false) && !escaneando && (
          <button
            type="button"
            onClick={empezar}
            className={botonPrimario}
          >
            {soloAviso ? "Reconectar WhatsApp" : estado === "desconectado" ? "Reescanear WhatsApp" : "Vincular WhatsApp"}
          </button>
        )}
        {escaneando && (
          <button
            type="button"
            onClick={() => {
              setEscaneando(false);
              setQr(null);
            }}
            className="rounded-[10px] border border-line bg-surface-200 px-4 py-2 text-[13px] font-semibold hover:bg-surface-100"
          >
            Cancelar
          </button>
        )}
      </div>

      {!soloAviso && estado === "conectado" && (
        <p role="status" className="mt-3 text-sm text-ink-muted">
          Tu WhatsApp está vinculado: el asistente ya puede recibir y atender pedidos.
        </p>
      )}
      {!soloAviso && estado === "sin_instancia" && (
        <p className="mt-3 text-sm text-ink-muted">
          Este local todavía no tiene su cuenta de WhatsApp creada. Escríbele a Starck Labs para activarla.
        </p>
      )}
      {vinculo?.ok === false && vinculo.error && (
        <p role="alert" className="mt-3 text-sm text-danger">
          {vinculo.error}
        </p>
      )}

      {escaneando && (
        <div className="mt-4 space-y-3">
          <ol className="list-decimal space-y-1 pl-5 text-sm text-ink-muted">
            <li>En el teléfono del local abre WhatsApp.</li>
            <li>Ve a <strong>Ajustes → Dispositivos vinculados → Vincular un dispositivo</strong>.</li>
            <li>Escanea este código. Se renueva solo si tarda.</li>
          </ol>
          {qr?.imagen ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={qr.imagen}
              alt="Código QR para vincular WhatsApp"
              width={260}
              height={260}
              className={`light w-64 rounded-xl border border-line bg-surface-100 p-2 ${soloAviso ? "aspect-square h-auto max-w-full" : "h-64"}`}
            />
          ) : (
            <p className="text-sm text-ink-muted">{cargando ? "Generando el código…" : "Esperando el código…"}</p>
          )}
          {qr?.codigo && (
            <p className="text-sm">
              O escribe este código en el teléfono: <strong className="font-mono tracking-wider">{qr.codigo}</strong>
            </p>
          )}
        </div>
      )}
    </div>
  );
}
