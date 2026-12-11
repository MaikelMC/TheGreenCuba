CREATE TABLE "sticker_categories" (
	"id" text PRIMARY KEY NOT NULL,
	"nombre" text NOT NULL,
	"slug" text NOT NULL,
	"orden" integer DEFAULT 0 NOT NULL,
	"categorias_catalogo" text[] DEFAULT '{}'::text[] NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sticker_categories_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "stickers" (
	"id" text PRIMARY KEY NOT NULL,
	"categoria_id" text NOT NULL,
	"nombre" text NOT NULL,
	"etiquetas" text[] DEFAULT '{}'::text[] NOT NULL,
	"archivo" text NOT NULL,
	"miniatura" text NOT NULL,
	"ancho" integer NOT NULL,
	"alto" integer NOT NULL,
	"activo" boolean DEFAULT true NOT NULL,
	"orden" integer DEFAULT 0 NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "stickers" ADD CONSTRAINT "stickers_categoria_id_sticker_categories_id_fk" FOREIGN KEY ("categoria_id") REFERENCES "public"."sticker_categories"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "sticker_categories_orden_idx" ON "sticker_categories" USING btree ("orden");--> statement-breakpoint
CREATE INDEX "stickers_categoria_orden_idx" ON "stickers" USING btree ("categoria_id","orden");--> statement-breakpoint
CREATE INDEX "stickers_activo_idx" ON "stickers" USING btree ("activo");--> statement-breakpoint
ALTER TABLE "estados_publicados" ADD CONSTRAINT "estados_publicados_sticker_id_stickers_id_fk" FOREIGN KEY ("sticker_id") REFERENCES "public"."stickers"("id") ON DELETE set null ON UPDATE no action;