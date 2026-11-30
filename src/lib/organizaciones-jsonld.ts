import { siteConfig } from "@/config/site";
import { KYNARI } from "@/content/landing-negocios";
import { absoluteUrl } from "@/lib/structured-data";

/**
 * Las dos organizaciones que hay detrás del sitio, dichas para schema.org.
 *
 * La Verde es un producto de Kynari, y eso no es una frase de marketing: es la
 * relación que los buscadores necesitan para no tomar dos sitios por dos
 * empresas sin nada que ver. Se declara con `parentOrganization` apuntando al
 * `@id` de Kynari, que es como schema.org une entidades entre documentos.
 *
 * Solo se afirma lo que se sabe: el nombre, la URL, el logo que ya se sirve y
 * los dos fundadores que están en la página. **No hay `sameAs`** porque no hay
 * perfiles sociales verificados de Kynari; un `sameAs` inventado es peor que
 * ninguno, y se añade el día que existan.
 *
 * El logo de Kynari se publica desde este mismo dominio (`/kynari-logo.png`),
 * que es la copia que la web de La Verde ya usa. Se declara la URL absoluta
 * porque schema.org no resuelve rutas relativas.
 */

/** El `@id` estable de Kynari: su propia web con el ancla de organización. */
export const KYNARI_ID = `${KYNARI.url.replace(/\/$/, "")}/#organization`;

/** El `@id` estable de La Verde: la portada con el ancla de organización. */
export const LA_VERDE_ID = `${siteConfig.url.replace(/\/$/, "")}/#organization`;

export function kynariJsonLd(): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": KYNARI_ID,
    name: KYNARI.nombre,
    url: KYNARI.url,
    logo: absoluteUrl("/kynari-logo.png"),
    description: KYNARI.descripcion,
    /* Empresa internacional con clientes en todo el mundo: no se declara una
       ciudad ni un país, sino el alcance. */
    areaServed: "Worldwide",
    founder: KYNARI.fundadores.map((persona) => {
      /* Los perfiles que la página enseña, y solo esos: vacío = no hay. */
      const perfiles = Object.values(persona.redes).filter(Boolean);
      return {
        "@type": "Person",
        name: persona.nombre,
        jobTitle: persona.rol,
        ...(perfiles.length > 0 ? { sameAs: perfiles } : {}),
      };
    }),
  };
}

export function laVerdeJsonLd(): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": LA_VERDE_ID,
    name: siteConfig.name,
    url: siteConfig.url,
    logo: absoluteUrl("/logo.png"),
    description: siteConfig.description,
    areaServed: {
      "@type": "Country",
      name: "Cuba",
    },
    /* La relación que importa: La Verde no es un proyecto suelto. */
    parentOrganization: { "@id": KYNARI_ID },
  };
}

/** `WebSite` con el buscador del directorio, para el resultado de sitelinks. */
export function websiteJsonLd(): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${siteConfig.url.replace(/\/$/, "")}/#website`,
    /* Lo que Google usa para el nombre del sitio en los resultados, en vez
       del subdominio: el nombre, sus variantes y la URL de la portada con la
       barra final, igual que el canonical de la portada. */
    name: siteConfig.name,
    alternateName: ["La Verde Cuba", "laverdecuba"],
    url: `${siteConfig.url.replace(/\/$/, "")}/`,
    inLanguage: "es-CU",
    description: siteConfig.description,
    publisher: { "@id": LA_VERDE_ID },
    potentialAction: {
      "@type": "SearchAction",
      target: {
        "@type": "EntryPoint",
        urlTemplate: `${siteConfig.url.replace(/\/$/, "")}/lugares?q={search_term_string}`,
      },
      "query-input": "required name=search_term_string",
    },
  };
}

/**
 * Las dos organizaciones juntas, para las páginas que las enseñan: la portada
 * (que tiene la sección de Kynari) y `/negocios` (que también).
 */
export function organizacionesJsonLd(): Record<string, unknown>[] {
  return [kynariJsonLd(), laVerdeJsonLd()];
}
