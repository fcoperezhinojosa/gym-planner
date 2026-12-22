import "server-only";
import { cacheLife } from "next/cache";
import { TIME_ZONE, todayISO } from "./dates";

/**
 * "Hoy" para usar en páginas en lugar de `await io(); todayISO()`.
 *
 * `io()` excluye del prefetch todo lo que venga detrás, así que cada cambio de pestaña esperaba
 * al servidor. Con `use cache: private` el valor se calcula en cada petición (no se guarda en el
 * servidor) y el navegador puede precargar la página entera, como mucho 5 minutos.
 */
export async function getToday(timeZone: string = TIME_ZONE): Promise<string> {
  "use cache: private";
  cacheLife({ stale: 300 });
  return todayISO(new Date(), timeZone);
}
