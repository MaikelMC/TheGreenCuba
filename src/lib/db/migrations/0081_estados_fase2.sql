CREATE TABLE "estados_brand" (
	"place_id" text PRIMARY KEY NOT NULL,
	"fondo" text DEFAULT '#13262F' NOT NULL,
	"superficie" text DEFAULT '#F4E6C8' NOT NULL,
	"acento" text DEFAULT '#F2B01E' NOT NULL,
	"precio" text DEFAULT '#B23A22' NOT NULL,
	"secundario" text DEFAULT '#2A9D8F' NOT NULL,
	"texto" text DEFAULT '#13262F' NOT NULL,
	"franja" text DEFAULT 'geometrico' NOT NULL,
	"tipografia" text DEFAULT 'fraunces' NOT NULL,
	"whatsapp" text,
	"horario" text,
	"categorias_descripcion" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "estados_publicados" ADD COLUMN "kind" text DEFAULT 'frase' NOT NULL;--> statement-breakpoint
ALTER TABLE "estados_publicados" ADD COLUMN "pages" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "estados_publicados" ADD COLUMN "image_source" text DEFAULT 'ninguno' NOT NULL;--> statement-breakpoint
ALTER TABLE "estados_publicados" ADD COLUMN "sticker_id" text;--> statement-breakpoint
ALTER TABLE "places" ADD COLUMN "estados_fase2" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "places" ADD COLUMN "estados_premium_hasta" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "productos" ADD COLUMN "especialidad" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "productos" ADD COLUMN "variante" text;--> statement-breakpoint
ALTER TABLE "estados_brand" ADD CONSTRAINT "estados_brand_place_id_places_id_fk" FOREIGN KEY ("place_id") REFERENCES "public"."places"("id") ON DELETE cascade ON UPDATE no action;