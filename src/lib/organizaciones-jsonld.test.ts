import assert from "node:assert/strict";
import { test } from "node:test";
import {
  KYNARI_ID,
  LA_VERDE_ID,
  kynariJsonLd,
  laVerdeJsonLd,
  organizacionesJsonLd,
  websiteJsonLd,
} from "@/lib/organizaciones-jsonld";

test("Kynari se declara como Organization con su web y sus fundadores", () => {
  const kynari = kynariJsonLd();
  assert.equal(kynari["@type"], "Organization");
  assert.equal(kynari["@id"], KYNARI_ID);
  assert.equal(kynari.url, "https://kynari.dev/");
  assert.match(String(kynari.logo), /^https:\/\/.+\/kynari-logo\.png$/);

  const fundadores = kynari.founder as { "@type": string; name: string }[];
  assert.equal(fundadores.length, 2);
  for (const persona of fundadores) {
    assert.equal(persona["@type"], "Person");
    assert.ok(persona.name.trim().length > 0);
  }
});

test("La Verde cuelga de Kynari por el @id de Kynari", () => {
  const laVerde = laVerdeJsonLd();
  assert.equal(laVerde["@id"], LA_VERDE_ID);
  assert.notEqual(LA_VERDE_ID, KYNARI_ID);
  assert.deepEqual(laVerde.parentOrganization, { "@id": KYNARI_ID });
});

test("el WebSite apunta a La Verde como editorial", () => {
  const web = websiteJsonLd();
  assert.equal(web["@type"], "WebSite");
  assert.deepEqual(web.publisher, { "@id": LA_VERDE_ID });

  const accion = web.potentialAction as { target: { urlTemplate: string } };
  assert.match(accion.target.urlTemplate, /\/lugares\?q=\{search_term_string\}$/);
});

test("las dos organizaciones se emiten juntas y sin sameAs inventados", () => {
  const [kynari, laVerde] = organizacionesJsonLd();
  assert.ok(kynari);
  assert.ok(laVerde);
  /* No hay perfiles de Kynari verificados: el día que existan, esta prueba es
     la que obliga a actualizarla y a añadirlos. */
  assert.equal(kynari.sameAs, undefined);
});
