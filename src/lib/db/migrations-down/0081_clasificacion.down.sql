-- Deshace 0081_clasificacion y los datos que escribió
-- `scripts/migrar-clasificacion.ts --aplicar`.
--
-- Drizzle no tiene `down`: se ejecuta a mano, en una transacción, y después se
-- borra la fila de 0081 en `drizzle.__drizzle_migrations` (ver la memoria
-- «migraciones-drizzle-control-vacio»). Orden: primero los datos, que leen
-- `clasificacion_cambios`, y al final el esquema.

BEGIN;

-- 1. Cada negocio vuelve a su primera clasificación registrada por la migración.
WITH primera AS (
  SELECT DISTINCT ON (negocio_id) negocio_id, tipo_antes, principal_antes
    FROM clasificacion_cambios
   WHERE autor = 'migracion'
   ORDER BY negocio_id, creado_en
)
UPDATE places p
   SET tipo_negocio = primera.tipo_antes,
       category_id = c.id
  FROM primera
  JOIN categories c
    ON c.slug = CASE primera.principal_antes
                  WHEN 'discoteca' THEN 'vida-nocturna'
                  WHEN 'mercado' THEN 'tienda'
                  ELSE primera.principal_antes
                END
 WHERE p.id = primera.negocio_id;

-- 2. La etiqueta que puso la migración.
UPDATE places SET tags = NULLIF(array_remove(tags, 'pizza'), '{}') WHERE id = 'jbhapLR1GcSU';

-- 3. Categorías: el slug viejo, la fila de Mercado y el orden de antes.
UPDATE categories SET slug = 'discoteca' WHERE id = 'jETUVu_BvkYB';
INSERT INTO categories (id, name, slug, description, icon, sort_order, emoji)
VALUES ('e0LdacV6kRe9', 'Mercado', 'mercado', NULL, 'ShoppingBag', 4, '🛍️')
ON CONFLICT (id) DO NOTHING;
UPDATE categories SET sort_order = CASE slug
  WHEN 'restaurante' THEN 1  WHEN 'cafeteria' THEN 2   WHEN 'discoteca' THEN 3
  WHEN 'mercado' THEN 4      WHEN 'tienda' THEN 5      WHEN 'servicio' THEN 6
  WHEN 'bar' THEN 7          WHEN 'hospedaje' THEN 8   WHEN 'cultura' THEN 9
  WHEN 'naturaleza' THEN 10  WHEN 'playa' THEN 11      ELSE 12 END;

-- 4. Esquema.
ALTER TABLE "places" DROP CONSTRAINT IF EXISTS "places_categoria_secundaria_id_categories_id_fk";
ALTER TABLE "places" DROP COLUMN IF EXISTS "datos_tipo";
ALTER TABLE "places" DROP COLUMN IF EXISTS "categoria_secundaria_id";
ALTER TABLE "categories" DROP COLUMN IF EXISTS "visible";
DROP TABLE IF EXISTS "clasificacion_cambios";

COMMIT;
