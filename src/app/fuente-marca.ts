import localFont from "next/font/local";

// Solo se usa en el eslogan. Sin precarga, se descarga cuando el texto de marca es visible.
export const fuenteMarca = localFont({
  src: "../assets/fredoka-600.ttf",
  weight: "600",
  display: "swap",
  preload: false,
});
