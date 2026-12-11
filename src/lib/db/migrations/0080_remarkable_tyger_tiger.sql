ALTER TABLE "clientes_frecuentes" ADD COLUMN "codigo" text;--> statement-breakpoint
ALTER TABLE "places" ADD COLUMN "tarjeta_apariencia" jsonb;--> statement-breakpoint
CREATE UNIQUE INDEX "clientes_frecuentes_place_codigo_idx" ON "clientes_frecuentes" USING btree ("place_id","codigo");