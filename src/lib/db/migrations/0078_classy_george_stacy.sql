CREATE TABLE "estados_ideas_uso" (
	"negocio_id" text NOT NULL,
	"fecha" text NOT NULL,
	"conteo" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "estados_ideas_uso_clave_unique" UNIQUE("negocio_id","fecha")
);
--> statement-breakpoint
CREATE TABLE "estados_publicados" (
	"id" text PRIMARY KEY NOT NULL,
	"negocio_id" text NOT NULL,
	"creado_por" text,
	"plantilla" text NOT NULL,
	"estilo" text NOT NULL,
	"frase" text NOT NULL,
	"palabra_clave" text,
	"payload" jsonb,
	"marca_agua" boolean DEFAULT true NOT NULL,
	"origen" text DEFAULT 'panel' NOT NULL,
	"semana" text NOT NULL,
	"orden" integer NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "estados_publicados_plaza_unique" UNIQUE("negocio_id","semana","orden")
);
--> statement-breakpoint
ALTER TABLE "places" ADD COLUMN "estados_whatsapp_activo" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "estados_ideas_uso" ADD CONSTRAINT "estados_ideas_uso_negocio_id_places_id_fk" FOREIGN KEY ("negocio_id") REFERENCES "public"."places"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "estados_publicados" ADD CONSTRAINT "estados_publicados_negocio_id_places_id_fk" FOREIGN KEY ("negocio_id") REFERENCES "public"."places"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "estados_publicados" ADD CONSTRAINT "estados_publicados_creado_por_users_id_fk" FOREIGN KEY ("creado_por") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "estados_publicados_negocio_idx" ON "estados_publicados" USING btree ("negocio_id","created_at");