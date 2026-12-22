"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { botonPrimario } from "@/components/admin/estilos";

const INTERVALO_MS = 5000;

export type MarcaPedido = { id: string; created_at: string };

// router.refresh puede remontar la vista. El audio y la referencia al último
// pedido sobreviven mientras el documento del navegador siga abierto.
const avisos = new Map<string, { ultimo: MarcaPedido | null; activo: boolean }>();
let audio: AudioContext | null = null;

function tocarAviso(audio: AudioContext) {
  const inicio = audio.currentTime;
  [660, 880].forEach((frecuencia, i) => {
    const tono = audio.createOscillator();
    const volumen = audio.createGain();
    const comienzo = inicio + i * 0.15;
    const fin = comienzo + 0.14;
    tono.frequency.value = frecuencia;
    volumen.gain.setValueAtTime(0, comienzo);
    volumen.gain.linearRampToValueAtTime(0.16, comienzo + 0.02);
    volumen.gain.linearRampToValueAtTime(0, fin);
    tono.connect(volumen).connect(audio.destination);
    tono.onended = () => {
      tono.disconnect();
      volumen.disconnect();
    };
    tono.start(comienzo);
    tono.stop(fin);
  });
}

export function ActualizarPedidos({ negocioId, ultimo }: { negocioId: string; ultimo: MarcaPedido | null | undefined }) {
  const router = useRouter();
  const [pendiente, iniciarActualizacion] = useTransition();

  useEffect(() => {
    if (pendiente) return;

    const actualizar = () => {
      if (document.visibilityState === "visible") {
        iniciarActualizacion(() => router.refresh());
      }
    };

    const intervalo = window.setInterval(actualizar, INTERVALO_MS);
    document.addEventListener("visibilitychange", actualizar);
    return () => {
      window.clearInterval(intervalo);
      document.removeEventListener("visibilitychange", actualizar);
    };
  }, [router, pendiente, iniciarActualizacion]);

  const [sonido, setSonido] = useState(() => avisos.get(negocioId)?.activo ?? false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (ultimo === undefined) return;
    const aviso = avisos.get(negocioId);
    if (!aviso) {
      avisos.set(negocioId, { ultimo, activo: false });
      return;
    }
    const previo = aviso.ultimo;
    if (!ultimo || (previo && (ultimo.created_at < previo.created_at ||
      (ultimo.created_at === previo.created_at && ultimo.id <= previo.id)))) return;
    aviso.ultimo = ultimo;
    if (aviso.activo && audio?.state === "running") tocarAviso(audio);
  }, [negocioId, ultimo]);

  async function alternarSonido() {
    if (sonido) {
      const aviso = avisos.get(negocioId);
      if (aviso) aviso.activo = false;
      setSonido(false);
      return;
    }
    try {
      audio ??= new AudioContext();
      if (audio.state !== "running") await audio.resume();
      avisos.set(negocioId, { ultimo: avisos.get(negocioId)?.ultimo ?? ultimo ?? null, activo: true });
      setError("");
      setSonido(true);
    } catch {
      setError("El navegador no pudo activar el sonido.");
    }
  }

  return (
    <div className="mb-4">
      <button type="button" onClick={alternarSonido} className={botonPrimario}>
        {sonido ? "Silenciar avisos" : "Activar sonido"}
      </button>
      {error && <p role="alert" className="mt-1 text-sm text-ink-muted">{error}</p>}
    </div>
  );
}
