import {
  CakeSlice,
  Coffee,
  IceCreamCone,
  Pizza,
  Scissors,
  ShoppingBag,
  Sparkles,
  Star,
  Ticket,
  UtensilsCrossed,
  Wine,
  type LucideIcon,
} from "lucide-react";
import type { SelloTarjeta } from "@/lib/tarjeta-tipos";

/** El icono de trazo de cada sello. La lista de claves vive en `tarjeta-tipos.ts`. */
export const ICONO_SELLO: Record<SelloTarjeta, LucideIcon> = {
  pizza: Pizza,
  plato: UtensilsCrossed,
  pastel: CakeSlice,
  helado: IceCreamCone,
  taza: Coffee,
  copa: Wine,
  tijeras: Scissors,
  brillo: Sparkles,
  bolsa: ShoppingBag,
  ticket: Ticket,
  estrella: Star,
};
