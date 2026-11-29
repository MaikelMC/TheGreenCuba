CREATE TABLE "testimonios" (
	"id" text PRIMARY KEY NOT NULL,
	"negocio_id" text NOT NULL,
	"texto" text NOT NULL,
	"autor" text NOT NULL,
	"permiso" boolean DEFAULT false NOT NULL,
	"permiso_en" timestamp,
	"creado_en" timestamp DEFAULT now() NOT NULL,
	"actualizado_en" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "solicitudes_landing" (
	"id" text PRIMARY KEY NOT NULL,
	"negocio" text DEFAULT '' NOT NULL,
	"categoria_slug" text NOT NULL,
	"categoria" text NOT NULL,
	"problemas" text DEFAULT '' NOT NULL,
	"detalle" text,
	"whatsapp" text NOT NULL,
	"recomendacion" jsonb,
	"estado" text DEFAULT 'nueva' NOT NULL,
	"creado_en" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "places" ADD COLUMN "mostrar_en_landing" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "places" ADD COLUMN "mostrar_en_landing_desde" timestamp;--> statement-breakpoint
ALTER TABLE "places" ADD COLUMN "mostrar_en_landing_por" text;--> statement-breakpoint
ALTER TABLE "testimonios" ADD CONSTRAINT "testimonios_negocio_id_places_id_fk" FOREIGN KEY ("negocio_id") REFERENCES "public"."places"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "testimonios_negocio_idx" ON "testimonios" USING btree ("negocio_id");--> statement-breakpoint
CREATE INDEX "testimonios_permiso_idx" ON "testimonios" USING btree ("permiso");--> statement-breakpoint
CREATE INDEX "solicitudes_landing_fecha_idx" ON "solicitudes_landing" USING btree ("creado_en");--> statement-breakpoint
CREATE INDEX "solicitudes_landing_estado_idx" ON "solicitudes_landing" USING btree ("estado");