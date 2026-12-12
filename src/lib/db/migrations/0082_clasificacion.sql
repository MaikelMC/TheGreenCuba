CREATE TABLE "clasificacion_cambios" (
	"id" text PRIMARY KEY NOT NULL,
	"negocio_id" text NOT NULL,
	"tipo_antes" text,
	"principal_antes" text,
	"secundaria_antes" text,
	"tipo_despues" text,
	"principal_despues" text,
	"secundaria_despues" text,
	"motivo" text NOT NULL,
	"autor" text NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "categories" ADD COLUMN "visible" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "places" ADD COLUMN "categoria_secundaria_id" text;--> statement-breakpoint
ALTER TABLE "places" ADD COLUMN "datos_tipo" jsonb;--> statement-breakpoint
ALTER TABLE "clasificacion_cambios" ADD CONSTRAINT "clasificacion_cambios_negocio_id_places_id_fk" FOREIGN KEY ("negocio_id") REFERENCES "public"."places"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "clasificacion_cambios_negocio_idx" ON "clasificacion_cambios" USING btree ("negocio_id","creado_en");--> statement-breakpoint
ALTER TABLE "places" ADD CONSTRAINT "places_categoria_secundaria_id_categories_id_fk" FOREIGN KEY ("categoria_secundaria_id") REFERENCES "public"."categories"("id") ON DELETE set null ON UPDATE no action;