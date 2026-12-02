CREATE TABLE "catalogo_versiones" (
	"id" text PRIMARY KEY NOT NULL,
	"creada_en" timestamp DEFAULT now() NOT NULL,
	"admin_id" text,
	"admin_nombre" text NOT NULL,
	"cambios" jsonb NOT NULL,
	"catalogo" jsonb NOT NULL,
	"restaura_de" text
);
--> statement-breakpoint
ALTER TABLE "catalogo_versiones" ADD CONSTRAINT "catalogo_versiones_admin_id_users_id_fk" FOREIGN KEY ("admin_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "catalogo_versiones_creada_idx" ON "catalogo_versiones" USING btree ("creada_en");