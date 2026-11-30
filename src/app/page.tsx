import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AbiertoAhora } from "@/components/landing/abierto-ahora";
import { AsiDeFacil } from "@/components/landing/asi-de-facil";
import { ExploraCiudad } from "@/components/landing/explora-ciudad";
import {
  FAQUsuarios,
  PREGUNTAS_USUARIOS,
} from "@/components/landing/faq-usuarios";
import { Header } from "@/components/landing/header";
import { Hero } from "@/components/landing/hero";
import { Kynari } from "@/components/landing/kynari";
import { NegocioCTA } from "@/components/landing/negocio-cta";
import { TopMensual } from "@/components/landing/top-mensual";
import { ADomicilio } from "@/components/landing/a-domicilio";
import { Footer } from "@/components/layout/footer";
import { JsonLd } from "@/components/seo/json-ld";
import { getAppUser } from "@/lib/auth/user";
import { faqPageJsonLd } from "@/lib/faq-page-jsonld";
import { organizacionesJsonLd } from "@/lib/organizaciones-jsonld";
import { siteConfig } from "@/config/site";
import { cargarPortada } from "@/lib/portada-server";
import { OG_IMAGEN } from "@/lib/structured-data";
import { GuiasCiudad } from "@/components/landing/guias-ciudad";
import { RastreoLanding } from "@/components/landing/rastreo";

/**
 * La portada de quien busca.
 *
 * Antes vendía el alta de negocios; eso vive ahora en `/negocios`. Aquí la
 * página responde a una sola pregunta —dónde comer, comprar o resolver algo en
 * Cuba— con negocios reales, su estado y su horario, y con un buscador que
 * funciona sin cuenta.
 *
 * Todo lo que se enseña sale de la base: los abiertos, el ranking del último
 * mes y las categorías con fichas. Lo que no existe no se pinta; no hay
 * ejemplos ni cifras de relleno.
 */
/* La portada ya no es una página que se cachee: quien entra con sesión no la
   ve —se va al mapa o a su panel— y para pintarla hay que saber si hay sesión.
   Los datos que enseña siguen saliendo de las consultas cacheadas del catálogo.
   `force-dynamic` se declara para que el build no intente prerenderizarla y
   llore por la sesión. */
export const dynamic = "force-dynamic";

/**
 * El canonical va aquí y no en el layout raíz.
 *
 * Puesto en el layout se heredaría en **todas** las páginas, y una ficha que no
 * declare el suyo le estaría diciendo a Google «la buena es la portada», que es
 * la forma más silenciosa de sacar del índice justo las páginas que interesan.
 * Cada ruta de valor declara el suyo; esta es la portada y le toca «/».
 */
/* Empieza por «La Verde |»: es una de las señales con las que Google elige el
   nombre del sitio, junto al `WebSite` y `og:site_name` del layout raíz. */
const TITULO = "La Verde | Encuentra dónde comer, comprar y resolver en Cuba";
/* ~150 caracteres: la IA, «abierto ahora», CUP y planta, que es lo que se busca. */
const DESCRIPCION =
  "Pregúntale a la IA dónde comer, comprar o resolver en Cuba: qué está abierto ahora, quién acepta CUP y quién tiene planta. Gratis y sin registrarte.";

export const metadata: Metadata = {
  title: { absolute: TITULO },
  description: DESCRIPCION,
  /* Sin `alternates.canonical`: Next quita la barra final de la raíz y
     escribía `https://laverde.kynari.dev`. El canonical se pinta a mano en el
     render (`<link rel="canonical">`, que React sube al `<head>`) con la barra,
     igual que la `url` del `WebSite`. */
  /* La tarjeta de 1200×630 de `/api/og`. Antes iba `/logo.png`, un cuadrado
     que WhatsApp recortaba. */
  openGraph: {
    type: "website",
    title: TITULO,
    description: "Qué está abierto ahora, quién acepta CUP y quién tiene planta. Pregúntale a la IA.",
    url: "/",
    images: [OG_IMAGEN],
  },
  twitter: {
    card: "summary_large_image",
    title: TITULO,
    description: "Qué está abierto ahora, quién acepta CUP y quién tiene planta. Pregúntale a la IA.",
    images: [OG_IMAGEN.url],
  },
};


export default async function LandingPage() {
  /*
   * Quien ya entró no necesita el escaparate: un usuario va al mapa —que es lo
   * que viene a usar— y un dueño a su panel. Se resuelve en el servidor y con
   * un redirect, así el atrás del navegador no devuelve a la portada una y otra
   * vez; los anónimos reciben la página entera.
   *
   * La administración es la excepción: entra a la portada como cualquiera,
   * tenga sesión o no, porque su trabajo empieza en `/admin` y la portada es el
   * sitio donde ve lo mismo que ve el público.
   *
   * La sesión la resuelve el proxy (`needsAppUser` incluye `/`); aquí solo se
   * lee la cabecera, sin volver a preguntar a la base.
   */
  const user = await getAppUser().catch(() => null);
  if (user && user.role !== "admin") {
    redirect(user.role === "owner" ? "/business" : "/home");
  }

  const portada = await cargarPortada();

  return (
    <>
      <link rel="canonical" href={`${siteConfig.url.replace(/\/$/, "")}/`} />
      {/* Quién lo hace y quién es su casa: las dos organizaciones (La Verde y
          Kynari) y las preguntas. El `WebSite` va en el `<head>` del layout. */}
      <JsonLd
        data={[...organizacionesJsonLd(), faqPageJsonLd(PREGUNTAS_USUARIOS)]}
      />
      <div className="lv-dot-grid lv-fondo-vivo flex min-h-screen min-h-dvh flex-col font-lv-display text-ink">
        <a href="#content" className="skip-link">
          Saltar al contenido
        </a>
        <Header />

        <main id="content" className="flex-1">
          <Hero fotos={portada.fotosHero} />
          <AbiertoAhora
            ciudad={portada.ciudad}
            abiertos={portada.abiertos}
            cerrados={portada.cerrados}
          />
          <TopMensual lugares={portada.top} />
          <ADomicilio
            lugares={portada.domicilio}
            primeroEsTop={portada.domicilioPrimeroEsTop}
          />
          <ExploraCiudad
            ciudad={portada.ciudad}
            categorias={portada.categorias}
            provincias={portada.provincias}
          />
          <GuiasCiudad ciudad={portada.ciudad} />
          <AsiDeFacil />
          <NegocioCTA />
          <Kynari />
          <FAQUsuarios />
        </main>

        <Footer />
        <RastreoLanding />
      </div>
    </>
  );
}
