export const CITIES = [
  { value: "la-habana", label: "La Habana" },
  { value: "santiago-de-cuba", label: "Santiago de Cuba" },
  { value: "varadero", label: "Varadero" },
  { value: "trinidad", label: "Trinidad" },
  { value: "cienfuegos", label: "Cienfuegos" },
  { value: "holguin", label: "Holguín" },
  { value: "camaguey", label: "Camagüey" },
  { value: "matanzas", label: "Matanzas" },
  { value: "pinardelrio", label: "Pinar del Río" },
  { value: "other", label: "Otra" },
] as const;

export const CURRENCIES = [
  { value: "MLC", label: "USD Clásica", badge: "USD clásico en efectivo" },
  { value: "CUP", label: "CUP", badge: "Peso Cubano" },
  { value: "USD", label: "USD", badge: "Dólar Americano" },
  { value: "EUR", label: "EUR", badge: "Euro" },
] as const;

export const MOODS = [
  { value: "tranquilo", label: "Tranquilo" },
  { value: "fiesta", label: "Fiesta" },
  { value: "romantico", label: "Romántico" },
  { value: "familiar", label: "Familiar" },
  { value: "cultural", label: "Cultural" },
  { value: "aventura", label: "Aventura" },
  { value: "trabajo", label: "Trabajo" },
  { value: "salud", label: "Salud" },
] as const;

export const MAP_CONFIG = {
  defaultCenter: [23.1136, -82.3666] as [number, number], // Havana
  defaultZoom: 13,
  minZoom: 8,
  maxZoom: 18,
  tileUrl: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
} as const;

export const DAYS_OF_WEEK = [
  "Domingo",
  "Lunes",
  "Martes",
  "Miércoles",
  "Jueves",
  "Viernes",
  "Sábado",
] as const;
