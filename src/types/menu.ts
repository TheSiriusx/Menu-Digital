// Tipos del modelo público (solo las columnas que la clave anon puede leer; ver 0002_rls.sql).

export type Negocio = {
  id: string;
  slug: string;
  nombre: string;
  descripcion: string | null;
  tipo: string;
  logo_url: string | null;
  portada_url: string | null;
  color: string | null;
  telefono_whatsapp: string | null;
  horario: string | null;
  tasa_bs: number;
  activo: boolean;
};

export type Producto = {
  id: string;
  categoria_id: string | null;
  nombre: string;
  descripcion: string | null;
  precio_usd: number;
  disponible: boolean;
  foto_url: string | null;
  orden: number;
};

export type Categoria = {
  id: string;
  nombre: string;
  orden: number;
};

export type CategoriaConProductos = Categoria & { productos: Producto[] };

export type GrupoMenu = {
  id: string;
  nombre: string;
  descripcion: string | null;
  foto_url: string | null;
  opciones: { producto_id: string; etiqueta: string }[];
};

export type Menu = {
  negocio: Negocio & { tasa_modo: "manual" | "bcv" };
  grupos: GrupoMenu[];
  // El local no hace delivery: el pedido solo ofrece «Retiro en el local».
  soloRetiro: boolean;
  delivery: { modo: "retiro" | "cotizado" | "tarifa"; tarifa: number | null; condiciones: string };
  // Horario semanal del asistente (null si no se pudo leer): para «Abierto hasta las 7:00 pm».
  horario: import("@/lib/asistente").Horario | null;
  categorias: CategoriaConProductos[];
  // Productos cuya categoría fue eliminada: se muestran al final, sin título.
  sinCategoria: Producto[];
};
