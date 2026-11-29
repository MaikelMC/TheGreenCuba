import { Building2, Sparkles, UserRound } from "lucide-react";
import { Logo } from "./logo";
import { GUIAS_PUBLICADAS } from "@/content/guias";

/**
 * El pie del sitio.
 *
 * `usuarios` es el de la portada; `negocios` es el de `/negocios`, con la
 * columna puesta en lo que busca un dueño —servicios, diagnóstico, ejemplos— y
 * la vuelta al sitio de quien busca. Las dos comparten el eslogan, la autoría y
 * la línea legal, que son del producto y no de una página.
 */
export function Footer({ variant = "usuarios" }: { variant?: "usuarios" | "negocios" }) {
  const negocios = variant === "negocios";

  return (
    <footer className="landing-footer bg-verde-950 pt-16 pb-[calc(2.5rem+env(safe-area-inset-bottom))] text-[14px] text-white/70">
      <div className="mx-auto max-w-container px-5 md:px-8">
        <div className="flex flex-wrap justify-between items-start gap-gap-xl">
          <div className="max-w-[280px]">
            <div className="font-lv-display text-[18px] font-bold text-white flex items-center gap-gap-xs mb-gap-sm">
              <Logo className="h-[22px] w-auto shrink-0" />
              <span translate="no">La Verde</span>
            </div>
            <p className="text-[14px] leading-[1.6] text-white/70">
              Encuentra tu lugar en Cuba hablando como hablas.
            </p>
          </div>
          <div className="flex gap-gap-2xl flex-wrap">
            {negocios ? (
              <>
                <div>
                  <h3 className="font-lv-display text-[14px] font-semibold text-white mb-gap-sm">
                    Negocios
                  </h3>
                  <a href="/servicios" className="flex min-h-11 items-center text-[14px] text-white/70 transition-colors duration-500 hover:text-verde-300">
                    Servicios
                  </a>
                  <a href="/negocios#diagnostico" className="flex min-h-11 items-center text-[14px] text-white/70 transition-colors duration-500 hover:text-verde-300">
                    Diagnóstico
                  </a>
                  <a href="/negocios#ejemplos" className="flex min-h-11 items-center text-[14px] text-white/70 transition-colors duration-500 hover:text-verde-300">
                    Ejemplos
                  </a>
                  <a href="/ranking" className="flex min-h-11 items-center text-[14px] text-white/70 transition-colors duration-500 hover:text-verde-300">
                    Top del mes
                  </a>
                </div>
                <div>
                  <h3 className="font-lv-display text-[14px] font-semibold text-white mb-gap-sm">
                    La Verde
                  </h3>
                  <a href="/" className="flex min-h-11 items-center text-[14px] text-white/70 transition-colors duration-500 hover:text-verde-300">
                    Explorar sitios
                  </a>
                  <a href="/terminos#privacidad" className="flex min-h-11 items-center text-[14px] text-white/70 transition-colors duration-500 hover:text-verde-300">
                    Privacidad
                  </a>
                  <a href="/terminos" className="flex min-h-11 items-center text-[14px] text-white/70 transition-colors duration-500 hover:text-verde-300">
                    Términos
                  </a>
                  <a href="#kynari" className="flex min-h-11 items-center text-[14px] text-white/70 transition-colors duration-500 hover:text-verde-300">
                    Kynari
                  </a>
                </div>
              </>
            ) : (
              <>
                <div>
                  <h3 className="font-lv-display text-[14px] font-semibold text-white mb-gap-sm">Explorar</h3>
                  {/* La portada ya no tiene «Cómo funciona» ni «Ejemplos»: esos
                      anclas no llevaban a ninguna parte y ahora el catálogo se
                      abre por el mapa y el directorio. */}
                  <a href="/home" className="flex min-h-11 items-center text-[14px] text-white/70 transition-colors duration-500 hover:text-verde-300">Mapa</a>
                  <a href="/lugares" className="flex min-h-11 items-center text-[14px] text-white/70 transition-colors duration-500 hover:text-verde-300">Directorio</a>
                  <a href="/ranking" className="flex min-h-11 items-center text-[14px] text-white/70 transition-colors duration-500 hover:text-verde-300">Top del mes</a>
                  {GUIAS_PUBLICADAS.length > 0 && (
                    <a href="/guias" className="flex min-h-11 items-center text-[14px] text-white/70 transition-colors duration-500 hover:text-verde-300">Guías</a>
                  )}
                </div>
                <div>
                  <h3 className="font-lv-display text-[14px] font-semibold text-white mb-gap-sm">La Verde</h3>
                  <a href="/negocios" className="flex min-h-11 items-center text-[14px] text-white/70 transition-colors duration-500 hover:text-verde-300">Para negocios</a>
                  {/* Privacidad y Términos viven en la misma página, con la
                      privacidad anclada dentro. */}
                  <a href="/terminos#privacidad" className="flex min-h-11 items-center text-[14px] text-white/70 transition-colors duration-500 hover:text-verde-300">Privacidad</a>
                  <a href="/terminos" className="flex min-h-11 items-center text-[14px] text-white/70 transition-colors duration-500 hover:text-verde-300">Términos</a>
                  <a href="#kynari" className="flex min-h-11 items-center text-[14px] text-white/70 transition-colors duration-500 hover:text-verde-300">Kynari</a>
                </div>
              </>
            )}
            {/* Bloque «Creado por» del sitio de La Verde. */}
            <div>
              <h3 className="font-lv-display text-[14px] font-semibold text-white mb-gap-sm">Creado por</h3>
              <ul className="space-y-2 text-[14px] text-white/70">
                <li className="flex items-start gap-2">
                  <UserRound size={14} strokeWidth={2} className="mt-0.5 shrink-0 text-verde-300" aria-hidden />
                  <span>
                    <span className="font-semibold text-white">Maikel de Arma Mourlot</span>
                    <br />
                    creador de La Verde
                  </span>
                </li>
                <li className="flex items-center gap-2">
                  <Building2 size={14} strokeWidth={2} className="shrink-0 text-verde-300" aria-hidden />
                  <a
                    href="https://kynari.dev"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-11 items-center font-semibold text-white transition-colors duration-500 hover:text-verde-200"
                  >
                    Kynari
                  </a>
                </li>
                <li className="flex items-center gap-2">
                  <Sparkles size={14} strokeWidth={2} className="shrink-0 text-verde-300" aria-hidden />
                  Potencia tu vida con IA
                </li>
              </ul>
            </div>
          </div>
        </div>
        <p className="mt-gap-2xl border-t border-white/10 pt-gap-lg text-[13px]">
          &copy; {new Date().getFullYear()} La Verde · un producto de Kynari · Hecho en Cuba
        </p>
      </div>
    </footer>
  );
}
