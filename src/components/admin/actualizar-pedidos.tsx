"use client";

import { useRouter } from "next/navigation";
import { useEffect, useTransition } from "react";

const INTERVALO_MS = 5000;

export function ActualizarPedidos() {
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

  return null;
}
